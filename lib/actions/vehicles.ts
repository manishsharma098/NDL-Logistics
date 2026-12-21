"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { errorMessage, rethrowNavigation } from "@/lib/errors";
import { vehicleSchema } from "@/lib/validations";
import type { ActionResult } from "@/types/domain";

export async function saveVehicle(input: unknown): Promise<ActionResult> {
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };

  try {
    const { supabase, profile } = await requireOwner();
    const payload = {
      registration_number: parsed.data.registrationNumber,
      vehicle_type: parsed.data.vehicleType,
      make_model: parsed.data.makeModel,
      capacity: parsed.data.capacity,
      status: parsed.data.status ?? "available",
    };

    let vehicleId = parsed.data.id;
    if (!vehicleId) {
      const { data, error } = await supabase
        .from("vehicles")
        .insert({ ...payload, company_id: profile.companyId, status: "available" })
        .select("id")
        .single();
      if (error || !data) return { ok: false, error: errorMessage(error, "The vehicle could not be saved.") };
      vehicleId = data.id;
    } else {
      const { error } = await supabase.from("vehicles").update(payload).eq("id", vehicleId);
      if (error) return { ok: false, error: errorMessage(error) };
    }

    if (parsed.data.driverId) {
      const { error } = await supabase.rpc("assign_vehicle_driver", {
        p_vehicle_id: vehicleId,
        p_driver_id: parsed.data.driverId,
      });
      if (error) return { ok: false, error: errorMessage(error) };
    } else if (parsed.data.id) {
      const { error } = await supabase.rpc("assign_vehicle_driver", {
        p_vehicle_id: vehicleId,
        p_driver_id: null,
      });
      if (error) return { ok: false, error: errorMessage(error) };
    }

    if (!vehicleId) return { ok: false, error: "The vehicle could not be saved." };

    await writeAudit(parsed.data.id ? "vehicle.update" : "vehicle.create", "vehicles", vehicleId, {
      number: parsed.data.registrationNumber.toUpperCase(),
    });
    revalidatePath("/owner/vehicles");
    revalidatePath(`/owner/vehicles/${vehicleId}`);
    if (!parsed.data.id) redirect(`/owner/vehicles/${vehicleId}`);
    return { ok: true, message: "Vehicle saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}
