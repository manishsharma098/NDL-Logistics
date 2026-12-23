import "server-only";
import { getSessionContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowRate } from "@/lib/rate-limit";
import { errorMessage } from "@/lib/errors";
import { extensionFor, sniffFile } from "@/lib/files";
import { extractOdometer } from "@/lib/ocr";
import { roundConfidence } from "@/lib/utils";
import type { PhotoStage } from "@/types/domain";

const stages = new Set<PhotoStage>([
  "empty_vehicle",
  "loading",
  "unloading",
  "departure_meter",
  "final_meter",
]);

function numberOrNull(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export async function saveInspectionPhoto(tripId: string, form: FormData) {
  const session = await getSessionContext();
  if (!session?.profile || session.profile.role !== "driver" || session.profile.status !== "active") {
    return { status: 401, body: { ok: false, error: "Sign in as the driver to add a photo." } };
  }

  const limit = await allowRate(`photo:${session.profile.id}`, 40, 3600);
  if (!limit.ok) return { status: 429, body: { ok: false, error: limit.error } };

  const stageValue = String(form.get("stage") ?? "");
  if (!stages.has(stageValue as PhotoStage)) {
    return { status: 400, body: { ok: false, error: "Choose a valid photo step." } };
  }
  const stage = stageValue as PhotoStage;
  const file = form.get("photo");
  if (!(file instanceof File)) return { status: 400, body: { ok: false, error: "Take a photo with the camera." } };

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > 8 * 1024 * 1024) {
    return { status: 400, body: { ok: false, error: "That photo is too large. Move closer and try again." } };
  }
  const mime = sniffFile(bytes);
  if (!mime || mime === "application/pdf") {
    return { status: 400, body: { ok: false, error: "Use a camera photo." } };
  }

  const latitude = numberOrNull(form.get("latitude"));
  const longitude = numberOrNull(form.get("longitude"));
  const accuracy = numberOrNull(form.get("accuracy"));
  const meterStage = stage === "departure_meter" || stage === "final_meter";
  if (meterStage && (latitude == null || longitude == null)) {
    return { status: 400, body: { ok: false, error: "Allow location access for the KM meter photo." } };
  }

  const { data: driver } = await session.supabase
    .from("drivers")
    .select("id")
    .eq("profile_id", session.profile.id)
    .maybeSingle();
  if (!driver) return { status: 403, body: { ok: false, error: "Driver profile not found." } };

  const { data: trip } = await session.supabase
    .from("trips")
    .select("id, company_id, status")
    .eq("id", tripId)
    .eq("driver_id", driver.id)
    .maybeSingle();
  if (!trip) return { status: 404, body: { ok: false, error: "Trip not found." } };

  const path = `${trip.company_id}/${trip.id}/${stage}/${crypto.randomUUID()}.${extensionFor(mime)}`;
  const { error: uploadError } = await session.supabase.storage.from("trip-evidence").upload(path, bytes, {
    contentType: mime,
    upsert: false,
  });
  if (uploadError) return { status: 400, body: { ok: false, error: "The photo could not be saved." } };

  const { data: photo, error: photoError } = await session.supabase
    .from("trip_photos")
    .insert({
      trip_id: trip.id,
      company_id: trip.company_id,
      driver_id: driver.id,
      stage,
      storage_path: path,
      mime_type: mime,
      byte_size: bytes.length,
      latitude,
      longitude,
      accuracy_m: accuracy,
    })
    .select("id")
    .single();

  if (photoError || !photo) {
    await session.supabase.storage.from("trip-evidence").remove([path]);
    return { status: 400, body: { ok: false, error: errorMessage(photoError, "The photo could not be saved.") } };
  }

  if (!meterStage) return { status: 200, body: { ok: true, reading: null } };

  const ocrLimit = await allowRate(`ocr:${session.profile.id}`, 30, 3600);
  const extraction = ocrLimit.ok ? await extractOdometer(bytes) : { value: null, confidence: 0, rawText: "" };
  let reading: { id: string; extracted_value: number | string | null; confidence: number | string; status: string } | null = null;
  let readingError: { message: string } | null = null;
  try {
    const admin = createAdminClient();
    const inserted = await admin
      .from("meter_readings")
      .insert({
        trip_id: trip.id,
        company_id: trip.company_id,
        photo_id: photo.id,
        kind: stage === "departure_meter" ? "start" : "end",
        extracted_value: extraction.value,
        proposed_value: null,
        confidence: roundConfidence(extraction.confidence),
        raw_text: extraction.rawText,
        status: "extracted",
        latitude,
        longitude,
      })
      .select("id, extracted_value, confidence, status")
      .single();
    reading = inserted.data;
    readingError = inserted.error;
    if (reading && extraction.value != null) {
      const confirmed = await admin
        .from("meter_readings")
        .update({
          proposed_value: extraction.value,
          status: "confirmed",
          confirmed_by: session.profile.id,
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", reading.id)
        .select("id, extracted_value, confidence, status")
        .single();
      if (!confirmed.error && confirmed.data) reading = confirmed.data;
    }
  } catch {
    readingError = { message: "Meter reading was not saved." };
  }

  if (readingError || !reading) {
    return {
      status: 200,
      body: {
        ok: true,
        reading: null,
        error: "The photo was saved, but the KM could not be read. Take the photo again.",
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      reading: {
        id: reading.id,
        extractedValue: reading.extracted_value == null ? null : Number(reading.extracted_value),
        confidence: Number(reading.confidence),
        status: reading.status,
      },
    },
  };
}
