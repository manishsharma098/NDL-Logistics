"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireDriver, requireOwner } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { errorMessage, rethrowNavigation } from "@/lib/errors";
import { zonedInputToIso } from "@/lib/format";
import { plannedRoute } from "@/lib/routing";
import {
  approveTripSchema,
  cancelTripSchema,
  deliverySchema,
  locationSchema,
  readingSchema,
  tripSchema,
} from "@/lib/validations";
import type { ActionResult } from "@/types/domain";

function refreshTrip(id: string) {
  revalidatePath("/owner/dashboard");
  revalidatePath("/owner/trips");
  revalidatePath(`/owner/trips/${id}`);
  revalidatePath("/owner/reports");
  revalidatePath("/driver/dashboard");
  revalidatePath(`/driver/trips/${id}`);
}

export async function saveTrip(input: unknown): Promise<ActionResult> {
  const parsed = tripSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };

  try {
    const { supabase, profile } = await requireOwner();
    const departure = zonedInputToIso(parsed.data.expectedDeparture, profile.timezone);
    const arrival = zonedInputToIso(parsed.data.expectedArrival, profile.timezone);
    if (new Date(arrival) <= new Date(departure)) {
      return { ok: false, error: "Arrival must be after departure." };
    }

    if (!parsed.data.id) {
      const { data: trip, error } = await supabase
        .from("trips")
        .insert({
          company_id: profile.companyId,
          trip_code: "PENDING",
          driver_id: parsed.data.driverId,
          vehicle_id: parsed.data.vehicleId,
          loading_location: parsed.data.loadingLocation,
          delivery_location: parsed.data.deliveryLocation,
          expected_departure: departure,
          expected_arrival: arrival,
          notes: parsed.data.notes || null,
          created_by: profile.id,
        })
        .select("id")
        .single();
      if (error || !trip) return { ok: false, error: errorMessage(error, "The trip could not be created.") };

      const { error: goodsError } = await supabase.from("goods").insert({
        trip_id: trip.id,
        company_id: profile.companyId,
        name: parsed.data.goodsName,
        quantity: parsed.data.quantity,
        weight: parsed.data.weight,
        unit: parsed.data.unit,
      });
      if (goodsError) {
        await supabase.rpc("cancel_trip", { p_trip_id: trip.id, p_reason: "Goods could not be saved" });
        return { ok: false, error: errorMessage(goodsError, "The goods could not be saved.") };
      }

      await writeAudit("trip.create", "trips", trip.id, { code: trip.id });
      refreshTrip(trip.id);
      redirect(`/owner/trips/${trip.id}`);
    }

    const { data: existing } = await supabase
      .from("trips")
      .select("id, status")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (!existing || existing.status !== "assigned") {
      return { ok: false, error: "This trip can no longer be edited." };
    }

    const { count } = await supabase
      .from("trip_photos")
      .select("id", { count: "exact", head: true })
      .eq("trip_id", parsed.data.id);

    const changes: {
      loading_location: string;
      delivery_location: string;
      expected_departure: string;
      expected_arrival: string;
      notes: string | null;
      driver_id?: string;
      vehicle_id?: string;
    } = {
      loading_location: parsed.data.loadingLocation,
      delivery_location: parsed.data.deliveryLocation,
      expected_departure: departure,
      expected_arrival: arrival,
      notes: parsed.data.notes || null,
    };
    if (!count) {
      changes.driver_id = parsed.data.driverId;
      changes.vehicle_id = parsed.data.vehicleId;
    }

    const { error } = await supabase.from("trips").update(changes).eq("id", parsed.data.id);
    if (error) return { ok: false, error: errorMessage(error) };

    const { error: goodsError } = await supabase
      .from("goods")
      .update({
        name: parsed.data.goodsName,
        quantity: parsed.data.quantity,
        weight: parsed.data.weight,
        unit: parsed.data.unit,
        driver_confirmed_at: null,
      })
      .eq("trip_id", parsed.data.id);
    if (goodsError) return { ok: false, error: errorMessage(goodsError) };

    await writeAudit("trip.update", "trips", parsed.data.id, {});
    refreshTrip(parsed.data.id);
    return { ok: true, message: "Trip saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function cancelTrip(input: unknown): Promise<ActionResult> {
  const parsed = cancelTripSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a reason" };
  try {
    const { supabase } = await requireOwner();
    const { error } = await supabase.rpc("cancel_trip", {
      p_trip_id: parsed.data.tripId,
      p_reason: parsed.data.reason,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(parsed.data.tripId);
    return { ok: true, message: "Trip cancelled." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function approveTrip(input: unknown): Promise<ActionResult> {
  const parsed = approveTripSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter the final KM" };
  try {
    const { supabase } = await requireOwner();
    const { error } = await supabase.rpc("approve_trip", {
      p_trip_id: parsed.data.tripId,
      p_end_km: parsed.data.endKm,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(parsed.data.tripId);
    return { ok: true, message: "Trip approved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function returnTrip(tripId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireOwner();
    const { error } = await supabase.rpc("return_trip", { p_trip_id: tripId });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(tripId);
    return { ok: true, message: "Sent back to the driver." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function approveReading(input: unknown): Promise<ActionResult> {
  const parsed = readingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter the KM" };
  try {
    const { supabase } = await requireOwner();
    const { data: reading } = await supabase
      .from("meter_readings")
      .select("trip_id")
      .eq("id", parsed.data.readingId)
      .maybeSingle();
    const { error } = await supabase.rpc("approve_meter", {
      p_reading_id: parsed.data.readingId,
      p_value: parsed.data.value,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    if (reading?.trip_id) refreshTrip(reading.trip_id);
    return { ok: true, message: "Reading approved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function confirmGoods(tripId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireDriver();
    const { error } = await supabase.rpc("confirm_goods", { p_trip_id: tripId });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(tripId);
    return { ok: true };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function confirmReading(input: unknown): Promise<ActionResult> {
  const parsed = readingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter the KM on the meter" };
  try {
    const { supabase } = await requireDriver();
    const { data: reading } = await supabase
      .from("meter_readings")
      .select("trip_id")
      .eq("id", parsed.data.readingId)
      .maybeSingle();
    const { error } = await supabase.rpc("confirm_meter", {
      p_reading_id: parsed.data.readingId,
      p_value: parsed.data.value,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    if (reading?.trip_id) refreshTrip(reading.trip_id);
    return { ok: true };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function saveDelivery(input: unknown): Promise<ActionResult> {
  const parsed = deliverySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the delivery details" };
  try {
    const { supabase } = await requireDriver();
    const { error } = await supabase.rpc("save_delivery", {
      p_trip_id: parsed.data.tripId,
      p_unloaded: parsed.data.unloadedQuantity,
      p_damaged: parsed.data.damagedQuantity,
      p_missing: parsed.data.missingQuantity,
      p_notes: parsed.data.notes || "",
      p_lat: parsed.data.latitude,
      p_lng: parsed.data.longitude,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(parsed.data.tripId);
    return { ok: true, message: "Delivery saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function startTrip(input: unknown): Promise<ActionResult> {
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Allow location access to start the trip." };
  try {
    const { supabase } = await requireDriver();
    const { error } = await supabase.rpc("start_trip", {
      p_trip_id: parsed.data.tripId,
      p_lat: parsed.data.latitude,
      p_lng: parsed.data.longitude,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(parsed.data.tripId);
    return { ok: true, message: "Trip started." };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function finishTrip(input: unknown): Promise<ActionResult> {
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Allow location access to finish the trip." };
  try {
    const { supabase } = await requireDriver();
    const { data: trip } = await supabase
      .from("trips")
      .select("loading_location, delivery_location")
      .eq("id", parsed.data.tripId)
      .maybeSingle();
    if (!trip) return { ok: false, error: "Trip not found." };
    const route = await plannedRoute(trip.loading_location, trip.delivery_location);
    const { error } = await supabase.rpc("complete_trip", {
      p_trip_id: parsed.data.tripId,
      p_lat: parsed.data.latitude,
      p_lng: parsed.data.longitude,
      p_distance: route?.km ?? 0,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    refreshTrip(parsed.data.tripId);
    return { ok: true };
  } catch (error) {
    rethrowNavigation(error);
    return { ok: false, error: errorMessage(error) };
  }
}

export async function markNoticesRead(): Promise<void> {
  const { supabase, profile } = await requireOwner();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", profile.id)
    .is("read_at", null);
  revalidatePath("/owner/dashboard");
}
