"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAudit } from "@/lib/audit";
import { allowRate } from "@/lib/rate-limit";
import { errorMessage, rethrowNavigation } from "@/lib/errors";
import { digits } from "@/lib/utils";
import { hasServiceRole } from "@/lib/env";
import {
  createDriverSchema,
  driverPasswordSchema,
  driverStatusSchema,
  updateDriverSchema,
} from "@/lib/validations";
import type { ActionResult } from "@/types/domain";

function authEmail(phone: string, email: string) {
  return email || `d${phone}@drivers.ndl.invalid`;
}

export async function createDriver(input: unknown): Promise<ActionResult> {
  if (!hasServiceRole()) return { ok: false, error: "Driver accounts need the server service configuration." };
  const raw = (input ?? {}) as { phone?: string; email?: string };
  const parsed = createDriverSchema.safeParse({
    ...(typeof input === "object" && input ? input : {}),
    phone: digits(raw.phone ?? ""),
    email: raw.email?.trim() ?? "",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };

  const { supabase, profile } = await requireOwner();
  const limit = await allowRate(`driver:create:${profile.id}`, 20, 3600);
  if (!limit.ok) return limit;

  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: authEmail(parsed.data.phone, parsed.data.email),
    password: parsed.data.password,
    email_confirm: true,
  });
  if (authError || !created.user) {
    const message = authError?.message?.toLowerCase() ?? "";
    if (message.includes("already")) return { ok: false, error: "That email is already in use." };
    return { ok: false, error: "The driver account could not be created." };
  }

  const userId = created.user.id;
  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    company_id: profile.companyId,
    role: "driver",
    full_name: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email || null,
    status: "active",
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    return { ok: false, error: errorMessage(profileError, "The driver could not be saved.") };
  }

  const { data: driver, error: driverError } = await admin
    .from("drivers")
    .insert({
      profile_id: userId,
      company_id: profile.companyId,
      address: parsed.data.address,
      licence_number: parsed.data.licenceNumber,
      licence_expiry: parsed.data.licenceExpiry,
    })
    .select("id")
    .single();

  if (driverError || !driver) {
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
    return { ok: false, error: errorMessage(driverError, "The driver could not be saved.") };
  }

  if (parsed.data.vehicleId) {
    const { error: assignError } = await supabase.rpc("assign_vehicle_driver", {
      p_vehicle_id: parsed.data.vehicleId,
      p_driver_id: driver.id,
    });
    if (assignError) {
      revalidatePath("/owner/drivers");
      redirect(`/owner/drivers/${driver.id}?notice=vehicle`);
    }
  }

  await writeAudit("driver.create", "drivers", driver.id, { name: parsed.data.fullName });
  revalidatePath("/owner/drivers");
  redirect(`/owner/drivers/${driver.id}`);
}

export async function updateDriver(input: unknown): Promise<ActionResult> {
  const raw = (input ?? {}) as { phone?: string; email?: string };
  const parsed = updateDriverSchema.safeParse({
    ...(typeof input === "object" && input ? input : {}),
    phone: digits(raw.phone ?? ""),
    email: raw.email?.trim() ?? "",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };

  try {
    const { supabase } = await requireOwner();
    const { data: driver, error: lookupError } = await supabase
      .from("drivers")
      .select("id, profile_id")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (lookupError || !driver) return { ok: false, error: "Driver not found." };

    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        email: parsed.data.email || null,
      })
      .eq("id", driver.profile_id);
    if (profileError) return { ok: false, error: errorMessage(profileError) };

    const { error } = await supabase
      .from("drivers")
      .update({
        address: parsed.data.address,
        licence_number: parsed.data.licenceNumber,
        licence_expiry: parsed.data.licenceExpiry,
      })
      .eq("id", driver.id);
    if (error) return { ok: false, error: errorMessage(error) };

    const { data: currentVehicle } = await supabase
      .from("vehicles")
      .select("id")
      .eq("assigned_driver_id", driver.id)
      .maybeSingle();
    const nextVehicleId = parsed.data.vehicleId || null;
    if (nextVehicleId !== (currentVehicle?.id ?? null)) {
      if (nextVehicleId) {
        const { error: assignError } = await supabase.rpc("assign_vehicle_driver", {
          p_vehicle_id: nextVehicleId,
          p_driver_id: driver.id,
        });
        if (assignError) return { ok: false, error: errorMessage(assignError) };
      } else if (currentVehicle) {
        const { error: clearError } = await supabase.rpc("assign_vehicle_driver", {
          p_vehicle_id: currentVehicle.id,
          p_driver_id: null,
        });
        if (clearError) return { ok: false, error: errorMessage(clearError) };
      }
    }

    await writeAudit("driver.update", "drivers", driver.id, {});
    revalidatePath("/owner/drivers");
    revalidatePath(`/owner/drivers/${driver.id}`);
    return { ok: true, message: "Driver saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function setDriverStatus(input: unknown): Promise<ActionResult> {
  const parsed = driverStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  try {
    const { supabase } = await requireOwner();
    const { data: driver } = await supabase
      .from("drivers")
      .select("profile_id")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (!driver) return { ok: false, error: "Driver not found." };
    const { error } = await supabase
      .from("profiles")
      .update({ status: parsed.data.status })
      .eq("id", driver.profile_id);
    if (error) return { ok: false, error: errorMessage(error) };
    await writeAudit("driver.status", "drivers", parsed.data.id, { status: parsed.data.status });
    revalidatePath(`/owner/drivers/${parsed.data.id}`);
    revalidatePath("/owner/drivers");
    return { ok: true };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function setDriverPassword(input: unknown): Promise<ActionResult> {
  if (!hasServiceRole()) return { ok: false, error: "Password changes need the server service configuration." };
  const parsed = driverPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Choose a stronger password" };
  const { supabase, profile } = await requireOwner();
  const limit = await allowRate(`driver:password:${profile.id}`, 20, 3600);
  if (!limit.ok) return limit;
  const { data: driver } = await supabase.from("drivers").select("profile_id").eq("id", parsed.data.id).maybeSingle();
  if (!driver) return { ok: false, error: "Driver not found." };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(driver.profile_id, {
    password: parsed.data.password,
  });
  if (error) return { ok: false, error: "The password could not be changed." };
  await writeAudit("driver.password", "drivers", parsed.data.id, {});
  return { ok: true, message: "Password updated. Share it with the driver." };
}
