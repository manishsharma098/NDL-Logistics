import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/lib/rate-limit";
import { saveInspectionPhoto } from "@/lib/trips/capture";

export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Request was rejected." }, { status: 403 });
  }
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "Trip not found." }, { status: 404 });
  }
  const form = await request.formData();
  const result = await saveInspectionPhoto(id, form);
  if (result.status === 200) {
    revalidatePath(`/driver/trips/${id}`);
    revalidatePath(`/owner/trips/${id}`);
    revalidatePath("/owner/dashboard");
  }
  return NextResponse.json(result.body, { status: result.status });
}
