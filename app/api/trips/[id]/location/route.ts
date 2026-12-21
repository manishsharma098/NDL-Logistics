import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { allowRate, assertSameOrigin } from "@/lib/rate-limit";

const bodySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nullable().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Request was rejected." }, { status: 403 });
  }
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "Trip not found." }, { status: 404 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Location is invalid." }, { status: 400 });

  const session = await getSessionContext();
  if (!session?.profile || session.profile.role !== "driver" || session.profile.status !== "active") {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const limit = await allowRate(`ping:${id}`, 120, 3600);
  if (!limit.ok) return NextResponse.json({ ok: false, error: limit.error }, { status: 429 });

  const { error } = await session.supabase.rpc("record_location", {
    p_trip_id: id,
    p_lat: parsed.data.latitude,
    p_lng: parsed.data.longitude,
    p_accuracy: parsed.data.accuracy ?? null,
  });
  if (error) return NextResponse.json({ ok: false, error: "Location could not be saved." }, { status: 400 });
  revalidatePath(`/owner/trips/${id}`);
  return NextResponse.json({ ok: true });
}
