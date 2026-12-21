"use server";

import { revalidatePath } from "next/cache";
import { requireDriver, requireOwner } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAudit } from "@/lib/audit";
import { errorMessage, rethrowNavigation } from "@/lib/errors";
import { companySchema, passwordChangeSchema } from "@/lib/validations";
import type { ActionResult } from "@/types/domain";

export async function saveCompany(input: unknown): Promise<ActionResult> {
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the settings" };
  try {
    const { supabase, profile } = await requireOwner();
    const { error } = await supabase
      .from("companies")
      .update({
        name: parsed.data.name,
        timezone: parsed.data.timezone,
        suspicious_km: parsed.data.suspiciousKm,
        ocr_confidence_threshold: parsed.data.ocrConfidenceThreshold,
      })
      .eq("id", profile.companyId);
    if (error) return { ok: false, error: errorMessage(error) };
    await writeAudit("company.update", "companies", profile.companyId, {});
    revalidatePath("/owner/settings");
    return { ok: true, message: "Settings saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

async function changePassword(email: string, currentPassword: string, newPassword: string) {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (verifyError) return { ok: false as const, error: "Current password is incorrect." };
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { ok: false as const, error: "The new password could not be saved." };
  return { ok: true as const, message: "Password updated." };
}

export async function changeOwnerPassword(input: unknown): Promise<ActionResult> {
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the passwords" };
  const { profile } = await requireOwner();
  if (!profile.email) return { ok: false, error: "This account has no email for password changes." };
  return changePassword(profile.email, parsed.data.currentPassword, parsed.data.newPassword);
}

export async function changeDriverPassword(input: unknown): Promise<ActionResult> {
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the passwords" };
  try {
    const { user } = await requireDriver();
    const admin = createAdminClient();
    const { data } = await admin.auth.admin.getUserById(user.id);
    if (!data.user?.email) return { ok: false, error: "This account cannot change its password here." };
    return changePassword(data.user.email, parsed.data.currentPassword, parsed.data.newPassword);
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error, "The password could not be changed.") };
  }
}
