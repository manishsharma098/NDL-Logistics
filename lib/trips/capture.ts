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
  const reading = await saveMeterReading({
    tripId: trip.id,
    companyId: trip.company_id,
    photoId: photo.id,
    kind: stage === "departure_meter" ? "start" : "end",
    extraction,
    latitude,
    longitude,
    confirmedBy: session.profile.id,
    threshold: session.profile.ocrConfidenceThreshold,
  });

  if (!reading) {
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

type SavedReading = {
  id: string;
  extracted_value: number | string | null;
  confidence: number | string;
  status: string;
};

async function saveMeterReading({
  tripId,
  companyId,
  photoId,
  kind,
  extraction,
  latitude,
  longitude,
  confirmedBy,
  threshold,
}: {
  tripId: string;
  companyId: string;
  photoId: string;
  kind: "start" | "end";
  extraction: { value: number | null; confidence: number; rawText: string };
  latitude: number | null;
  longitude: number | null;
  confirmedBy: string | null;
  threshold: number;
}) {
  try {
    const admin = createAdminClient();
    const inserted = await admin
      .from("meter_readings")
      .insert({
        trip_id: tripId,
        company_id: companyId,
        photo_id: photoId,
        kind,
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
    let reading = inserted.data as SavedReading | null;
    if (inserted.error || !reading) {
      console.error("Meter reading insert failed", inserted.error?.message ?? "unknown");
      return null;
    }
    if (extraction.value != null && extraction.confidence >= threshold) {
      const confirmed = await admin
        .from("meter_readings")
        .update({
          proposed_value: extraction.value,
          status: "confirmed",
          confirmed_by: confirmedBy,
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", reading.id)
        .select("id, extracted_value, confidence, status")
        .single();
      if (!confirmed.error && confirmed.data) reading = confirmed.data as SavedReading;
    }
    return reading;
  } catch (error) {
    console.error("Meter reading was not saved", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

export async function ensureMeterReadings(tripId: string) {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return false;
  }

  const { data: trip } = await admin.from("trips").select("id, company_id, status").eq("id", tripId).maybeSingle();
  if (!trip || trip.status === "cancelled" || trip.status === "completed") return false;
  const { data: company } = await admin.from("companies").select("ocr_confidence_threshold").eq("id", trip.company_id).maybeSingle();
  const threshold = Number(company?.ocr_confidence_threshold ?? 0.72);

  const [{ data: photos }, { data: readings }] = await Promise.all([
    admin
      .from("trip_photos")
      .select("id, stage, storage_path, latitude, longitude, server_received_at")
      .eq("trip_id", tripId)
      .in("stage", ["departure_meter", "final_meter"])
      .order("server_received_at", { ascending: false }),
    admin.from("meter_readings").select("id, kind, photo_id, superseded_at").eq("trip_id", tripId),
  ]);

  const photosWithReading = new Set((readings ?? []).map((reading) => reading.photo_id));
  let created = false;

  for (const kind of ["start", "end"] as const) {
    if (kind === "start" && trip.status !== "assigned") continue;
    if (kind === "end" && trip.status !== "in_progress") continue;
    const stage = kind === "start" ? "departure_meter" : "final_meter";
    const photo = (photos ?? []).find((item) => item.stage === stage);
    if (!photo || photosWithReading.has(photo.id) || photo.latitude == null || photo.longitude == null) continue;

    const { data: existing } = await admin
      .from("meter_readings")
      .select("id")
      .eq("photo_id", photo.id)
      .maybeSingle();
    if (existing) continue;

    const downloaded = await admin.storage.from("trip-evidence").download(photo.storage_path);
    if (downloaded.error || !downloaded.data) continue;
    const bytes = Buffer.from(await downloaded.data.arrayBuffer());
    const extraction = await extractOdometer(bytes);
    const reading = await saveMeterReading({
      tripId: trip.id,
      companyId: trip.company_id,
      photoId: photo.id,
      kind,
      extraction,
      latitude: photo.latitude,
      longitude: photo.longitude,
      confirmedBy: null,
      threshold,
    });
    if (reading) created = true;
  }

  return created;
}
