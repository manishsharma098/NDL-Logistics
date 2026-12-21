"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServiceRole, publicEnv } from "@/lib/env";
import { allowRate, requestIp, siteUrl } from "@/lib/rate-limit";
import { errorMessage, rethrowNavigation } from "@/lib/errors";
import { homeFor, safeNextPath } from "@/lib/paths";
import { digits } from "@/lib/utils";
import { driverLoginSchema, forgotSchema, ownerLoginSchema, resetSchema } from "@/lib/validations";
import type { ActionResult } from "@/types/domain";

export async function signInOwner(input: unknown): Promise<ActionResult> {
  if (!publicEnv()) return { ok: false, error: "Supabase is not configured yet." };
  const parsed = ownerLoginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };

  const limit = await allowRate(`login:owner:${await requestIp()}`, 8, 600);
  if (!limit.ok) return limit;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { ok: false, error: "Email or password is incorrect." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Email or password is incorrect." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "owner") {
    await supabase.auth.signOut();
    return { ok: false, error: "Use the driver sign-in for this account." };
  }
  if (profile.status !== "active") {
    await supabase.auth.signOut();
    return { ok: false, error: "This account is inactive." };
  }

  redirect(safeNextPath(parsed.data.next, "owner") ?? homeFor("owner"));
}

export async function signInDriver(input: unknown): Promise<ActionResult> {
  if (!publicEnv()) return { ok: false, error: "Supabase is not configured yet." };
  if (!hasServiceRole()) return { ok: false, error: "The server is missing its service configuration." };
  const parsed = driverLoginSchema.safeParse({ ...((input ?? {}) as object), phone: digits(String((input as { phone?: string })?.phone ?? "")) });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };

  const ip = await requestIp();
  const limit = await allowRate(`login:driver:${ip}:${parsed.data.phone}`, 8, 600);
  if (!limit.ok) return limit;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, role, status")
    .eq("phone", parsed.data.phone)
    .eq("role", "driver")
    .maybeSingle();

  const supabase = await createClient();
  if (!profile) {
    await supabase.auth.signInWithPassword({
      email: "nobody@drivers.ndl.invalid",
      password: parsed.data.password,
    });
    return { ok: false, error: "Mobile number or password is incorrect." };
  }

  const { data: authUser, error: lookupError } = await admin.auth.admin.getUserById(profile.id);
  if (lookupError || !authUser.user?.email) {
    return { ok: false, error: "Mobile number or password is incorrect." };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: authUser.user.email,
    password: parsed.data.password,
  });
  if (error) return { ok: false, error: "Mobile number or password is incorrect." };
  if (profile.status !== "active") {
    await supabase.auth.signOut();
    return { ok: false, error: "Your account is inactive. Contact the fleet owner." };
  }

  redirect(safeNextPath(parsed.data.next, "driver") ?? homeFor("driver"));
}

export async function requestOwnerReset(input: unknown): Promise<ActionResult> {
  if (!hasServiceRole()) return { ok: false, error: "Password reset is not configured yet." };
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter the owner email" };
  const limit = await allowRate(`reset:${await requestIp()}`, 5, 600);
  if (!limit.ok) return limit;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, role, status")
    .eq("email", parsed.data.email)
    .eq("role", "owner")
    .maybeSingle();

  if (profile && profile.status === "active") {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    });
  }

  return { ok: true, message: "If an owner account uses that email, a reset link is on its way." };
}

export async function updatePassword(input: unknown): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Choose a stronger password" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Open the reset link from your email again." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: errorMessage(error, "The password could not be changed.") };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  redirect(profile?.role === "driver" ? "/driver/dashboard" : "/owner/dashboard");
}

export async function signOut() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (error) {
    rethrowNavigation(error);
  }
  redirect("/login");
}
