import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { cleanFileName, extensionFor, sniffFile } from "@/lib/files";
import { allowRate, assertSameOrigin } from "@/lib/rate-limit";

const kinds = ["rc", "insurance", "fitness", "invoice", "challan", "profile_photo"] as const;

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Request was rejected." }, { status: 403 });
  }
  const session = await getSessionContext();
  if (!session?.profile || session.profile.role !== "owner" || session.profile.status !== "active") {
    return NextResponse.json({ ok: false, error: "Only the owner can upload documents." }, { status: 401 });
  }
  const limit = await allowRate(`docs:${session.profile.id}`, 40, 3600);
  if (!limit.ok) return NextResponse.json({ ok: false, error: limit.error }, { status: 429 });

  const form = await request.formData();
  const kind = z.enum(kinds).safeParse(form.get("kind"));
  const vehicleId = z.string().uuid().safeParse(form.get("vehicleId"));
  const tripId = z.string().uuid().safeParse(form.get("tripId"));
  const driverId = z.string().uuid().safeParse(form.get("driverId"));
  const file = form.get("file");
  if (!kind.success || !(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Choose a document." }, { status: 400 });
  }
  const parents = [vehicleId.success, tripId.success, driverId.success].filter(Boolean).length;
  if (parents !== 1) return NextResponse.json({ ok: false, error: "Document target is missing." }, { status: 400 });
  if (kind.data === "profile_photo" && !driverId.success) {
    return NextResponse.json({ ok: false, error: "Profile photos belong to a driver." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > 8 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: "File must be 8 MB or smaller." }, { status: 400 });
  }
  const mime = sniffFile(bytes);
  if (!mime || (kind.data === "profile_photo" && mime === "application/pdf")) {
    return NextResponse.json({ ok: false, error: "Use a PDF or image." }, { status: 400 });
  }

  const folder = vehicleId.success
    ? `vehicles/${vehicleId.data}`
    : tripId.success
      ? `trips/${tripId.data}`
      : `drivers/${driverId.data}`;
  const path = `${session.profile.companyId}/${folder}/${kind.data}-${crypto.randomUUID()}.${extensionFor(mime)}`;
  const { error: uploadError } = await session.supabase.storage.from("documents").upload(path, bytes, {
    contentType: mime,
    upsert: false,
  });
  if (uploadError) return NextResponse.json({ ok: false, error: "The file could not be saved." }, { status: 400 });

  const { error } = await session.supabase.from("documents").insert({
    company_id: session.profile.companyId,
    vehicle_id: vehicleId.success ? vehicleId.data : null,
    trip_id: tripId.success ? tripId.data : null,
    driver_id: driverId.success ? driverId.data : null,
    kind: kind.data,
    storage_path: path,
    file_name: cleanFileName(file.name),
    mime_type: mime,
    byte_size: bytes.length,
    uploaded_by: session.profile.id,
  });
  if (error) {
    await session.supabase.storage.from("documents").remove([path]);
    return NextResponse.json({ ok: false, error: "The file could not be saved." }, { status: 400 });
  }

  if (kind.data === "profile_photo" && driverId.success) {
    await session.supabase.from("drivers").update({ photo_path: path }).eq("id", driverId.data);
    revalidatePath(`/owner/drivers/${driverId.data}`);
  }
  if (vehicleId.success) revalidatePath(`/owner/vehicles/${vehicleId.data}`);
  if (tripId.success) revalidatePath(`/owner/trips/${tripId.data}`);
  await writeAudit("document.upload", "documents", null, { kind: kind.data });
  return NextResponse.json({ ok: true });
}
