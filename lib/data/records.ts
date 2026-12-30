import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSessionContext, requireDriver, requireOwner } from "@/lib/auth";
import { plannedRoute } from "@/lib/routing";
import { signedUrlMap } from "@/lib/storage";
import { ensureMeterReadings } from "@/lib/trips/capture";
import { asNumber, one } from "@/lib/utils";
import type {
  DashboardData,
  DocumentKind,
  DriverRecord,
  GoodsUnit,
  MeterKind,
  MeterStatus,
  PhotoStage,
  TimeZone,
  TripDetail,
  TripListItem,
  TripStatus,
  VehicleRecord,
  VehicleStatus,
} from "@/types/domain";
import { goodsUnits, timeZones } from "@/types/domain";

const tripListSelect = `
  id, trip_code, status, loading_location, delivery_location, start_km, end_km, total_km,
  drivers ( profiles ( full_name ) ),
  vehicles ( registration_number )
`;

type TripListRow = {
  id: string;
  trip_code: string;
  status: TripStatus;
  loading_location: string;
  delivery_location: string;
  start_km: number | string | null;
  end_km: number | string | null;
  total_km: number | string | null;
  drivers: { profiles: { full_name: string } | { full_name: string }[] | null } | { profiles: { full_name: string } | { full_name: string }[] | null }[] | null;
  vehicles: { registration_number: string } | { registration_number: string }[] | null;
};

function mapTripList(row: TripListRow): TripListItem {
  const driver = one(row.drivers);
  const profile = one(driver?.profiles ?? null);
  const vehicle = one(row.vehicles);
  return {
    id: row.id,
    code: row.trip_code,
    driver: profile?.full_name ?? "—",
    vehicle: vehicle?.registration_number ?? "—",
    loadingLocation: row.loading_location,
    deliveryLocation: row.delivery_location,
    startKm: asNumber(row.start_km),
    endKm: asNumber(row.end_km),
    totalKm: asNumber(row.total_km),
    plannedKm: null,
    status: row.status,
  };
}

async function withPlannedKm(trips: TripListItem[]) {
  return Promise.all(
    trips.map(async (trip) => ({
      ...trip,
      plannedKm: (await plannedRoute(trip.loadingLocation, trip.deliveryLocation))?.km ?? null,
    })),
  );
}

export async function getDashboard(): Promise<DashboardData> {
  const { supabase, profile } = await requireOwner();
  const [vehicles, drivers, active, completed, recent, notices, review] = await Promise.all([
    supabase.from("vehicles").select("id", { count: "exact", head: true }),
    supabase.from("drivers").select("id", { count: "exact", head: true }),
    supabase
      .from("trips")
      .select("id", { count: "exact", head: true })
      .in("status", ["assigned", "in_progress", "pending_review"]),
    supabase.from("trips").select("id", { count: "exact", head: true }).eq("status", "completed"),
    supabase.from("trips").select(tripListSelect).order("created_at", { ascending: false }).limit(8),
    supabase
      .from("notifications")
      .select("id, title, body, trip_id, created_at")
      .eq("recipient_id", profile.id)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("trips")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_review"),
  ]);

  return {
    vehicles: vehicles.count ?? 0,
    drivers: drivers.count ?? 0,
    activeTrips: active.count ?? 0,
    completedTrips: completed.count ?? 0,
    recent: await withPlannedKm(((recent.data ?? []) as TripListRow[]).map(mapTripList)),
    notices: (notices.data ?? []).map((notice) => ({
      id: notice.id,
      title: notice.title,
      body: notice.body,
      tripId: notice.trip_id,
      createdAt: notice.created_at,
    })),
    reviewCount: review.count ?? 0,
  };
}

export async function listTrips(filters: { q?: string; status?: string }) {
  const { supabase } = await requireOwner();
  let query = supabase.from("trips").select(tripListSelect).order("created_at", { ascending: false }).limit(100);
  if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);
  const safe = (filters.q ?? "").replace(/[%_,().]/g, " ").trim().slice(0, 60);
  if (safe) {
    query = query.or(
      `trip_code.ilike.%${safe}%,loading_location.ilike.%${safe}%,delivery_location.ilike.%${safe}%`,
    );
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return withPlannedKm(((data ?? []) as TripListRow[]).map(mapTripList));
}

export async function listDrivers(): Promise<DriverRecord[]> {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase
    .from("drivers")
    .select(
      "id, address, licence_number, licence_expiry, photo_path, profile_id, profiles(full_name, phone, email, status), vehicles(id, registration_number)",
    )
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  const paths = (data ?? []).map((row) => row.photo_path).filter((path): path is string => Boolean(path));
  const urls = await signedUrlMap("documents", paths);

  return (data ?? []).map((row) => {
    const account = one(row.profiles as { full_name: string; phone: string | null; email: string | null; status: "active" | "inactive" } | { full_name: string; phone: string | null; email: string | null; status: "active" | "inactive" }[] | null);
    const vehicle = one(row.vehicles as { id: string; registration_number: string } | { id: string; registration_number: string }[] | null);
    return {
      id: row.id,
      name: account?.full_name ?? "Driver",
      phone: account?.phone ?? "",
      email: account?.email ?? null,
      address: row.address,
      licence: row.licence_number,
      licenceExpiry: row.licence_expiry,
      status: account?.status ?? "inactive",
      profileId: row.profile_id,
      vehicleId: vehicle?.id ?? null,
      vehicleNumber: vehicle?.registration_number ?? null,
      photoUrl: row.photo_path ? (urls.get(row.photo_path) ?? null) : null,
    };
  });
}

export async function tripsForDriver(driverId: string) {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase
    .from("trips")
    .select(tripListSelect)
    .eq("driver_id", driverId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return ((data ?? []) as TripListRow[]).map(mapTripList);
}

export async function getDriver(id: string) {
  const drivers = await listDrivers();
  return drivers.find((driver) => driver.id === id) ?? null;
}

export async function listVehicles(): Promise<VehicleRecord[]> {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase
    .from("vehicles")
    .select("id, registration_number, vehicle_type, make_model, capacity, status, assigned_driver_id, drivers(profiles(full_name))")
    .order("registration_number");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const driver = one(
      row.drivers as unknown as
        | { profiles: { full_name: string } | { full_name: string }[] | null }
        | { profiles: { full_name: string } | { full_name: string }[] | null }[]
        | null,
    );
    const account = one(driver?.profiles ?? null);
    return {
      id: row.id,
      number: row.registration_number,
      type: row.vehicle_type,
      makeModel: row.make_model,
      capacity: row.capacity,
      status: row.status as VehicleStatus,
      driverId: row.assigned_driver_id,
      driverName: account?.full_name ?? null,
    };
  });
}

export async function getVehicle(id: string) {
  const { supabase } = await requireOwner();
  const vehicles = await listVehicles();
  const vehicle = vehicles.find((item) => item.id === id);
  if (!vehicle) return null;
  const { data: documents } = await supabase
    .from("documents")
    .select("id, kind, file_name, storage_path, created_at")
    .eq("vehicle_id", id)
    .order("created_at", { ascending: false });
  const urls = await signedUrlMap(
    "documents",
    (documents ?? []).map((document) => document.storage_path),
  );
  return {
    ...vehicle,
    documents: (documents ?? []).map((document) => ({
      id: document.id,
      kind: document.kind as DocumentKind,
      name: document.file_name,
      url: urls.get(document.storage_path) ?? null,
      createdAt: document.created_at,
    })),
  };
}

export async function getTrip(id: string): Promise<TripDetail> {
  const session = await getSessionContext();
  if (!session?.user || !session.profile || session.profile.status !== "active") redirect("/login");
  const supabase = session.supabase;
  const { data, error } = await supabase
    .from("trips")
    .select(
      `
      id, trip_code, status, loading_location, delivery_location, expected_departure, expected_arrival,
      actual_departure, actual_completion, notes, cancel_reason, start_km, end_km, total_km, km_flagged, km_flag_reason,
      drivers ( id, licence_number, profiles ( full_name, phone ) ),
      vehicles ( id, registration_number, vehicle_type, make_model ),
      goods ( name, quantity, weight, unit, driver_confirmed_at ),
      trip_photos ( id, stage, storage_path, server_received_at, latitude, longitude ),
      meter_readings ( id, kind, extracted_value, proposed_value, confidence, status, raw_text, created_at, superseded_at, photo_id, latitude, longitude ),
      delivery_proofs ( unloaded_quantity, damaged_quantity, missing_quantity, notes, latitude, longitude, recorded_at ),
      trip_locations ( latitude, longitude, server_received_at, source ),
      documents ( id, kind, file_name, storage_path )
    `,
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) notFound();

  if (await ensureMeterReadings(data.id)) {
    const refreshed = await supabase
      .from("meter_readings")
      .select(
        "id, kind, extracted_value, proposed_value, confidence, status, raw_text, created_at, superseded_at, photo_id, latitude, longitude",
      )
      .eq("trip_id", data.id);
    if (refreshed.data) data.meter_readings = refreshed.data;
  }

  const photoPaths = (data.trip_photos ?? []).map((photo) => photo.storage_path);
  const docPaths = (data.documents ?? []).map((document) => document.storage_path);
  const [photoUrls, docUrls, route] = await Promise.all([
    signedUrlMap("trip-evidence", photoPaths),
    signedUrlMap("documents", docPaths),
    plannedRoute(data.loading_location, data.delivery_location),
  ]);
  const photoUrlById = new Map(
    (data.trip_photos ?? []).map((photo) => [photo.id, photoUrls.get(photo.storage_path) ?? null]),
  );

  const driver = one(data.drivers);
  const driverProfile = one(driver?.profiles ?? null);
  const vehicle = one(data.vehicles);
  const goods = one(data.goods);
  const delivery = one(data.delivery_proofs);
  const locations = [...(data.trip_locations ?? [])].sort((a, b) =>
    a.server_received_at < b.server_received_at ? 1 : -1,
  );
  const latest = locations[0] ?? null;
  const unit = goodsUnits.includes(goods?.unit as GoodsUnit) ? (goods?.unit as GoodsUnit) : "kg";
  const timezone = timeZones.includes(session.profile.timezone) ? session.profile.timezone : ("Asia/Kolkata" as TimeZone);

  if (!driver || !vehicle) notFound();

  return {
    id: data.id,
    code: data.trip_code,
    status: data.status as TripStatus,
    loadingLocation: data.loading_location,
    deliveryLocation: data.delivery_location,
    expectedDeparture: data.expected_departure,
    expectedArrival: data.expected_arrival,
    actualDeparture: data.actual_departure,
    actualCompletion: data.actual_completion,
    notes: data.notes,
    cancelReason: data.cancel_reason,
    startKm: asNumber(data.start_km),
    endKm: asNumber(data.end_km),
    totalKm: asNumber(data.total_km),
    plannedKm: route?.km ?? null,
    plannedMinutes: route?.minutes ?? null,
    kmFlagged: data.km_flagged,
    kmFlagReason: data.km_flag_reason,
    driver: {
      id: driver.id,
      name: driverProfile?.full_name ?? "Driver",
      phone: driverProfile?.phone ?? null,
      licence: driver.licence_number,
    },
    vehicle: {
      id: vehicle.id,
      number: vehicle.registration_number,
      type: vehicle.vehicle_type,
      makeModel: vehicle.make_model,
    },
    goods: goods
      ? {
          name: goods.name,
          quantity: asNumber(goods.quantity) ?? 0,
          weight: asNumber(goods.weight) ?? 0,
          unit,
          confirmedAt: goods.driver_confirmed_at,
        }
      : null,
    photos: (data.trip_photos ?? [])
      .map((photo) => ({
        id: photo.id,
        stage: photo.stage as PhotoStage,
        url: photoUrls.get(photo.storage_path) ?? null,
        receivedAt: photo.server_received_at,
        latitude: photo.latitude,
        longitude: photo.longitude,
      }))
      .sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1)),
    readings: (data.meter_readings ?? [])
      .map((reading) => ({
        id: reading.id,
        kind: reading.kind as MeterKind,
        extracted: asNumber(reading.extracted_value),
        proposed: asNumber(reading.proposed_value),
        confidence: asNumber(reading.confidence) ?? 0,
        status: reading.status as MeterStatus,
        rawText: reading.raw_text,
        receivedAt: reading.created_at,
        active: reading.superseded_at == null,
        photoId: reading.photo_id,
        photoUrl: photoUrlById.get(reading.photo_id) ?? null,
        latitude: asNumber(reading.latitude),
        longitude: asNumber(reading.longitude),
      }))
      .sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1)),
    delivery: delivery
      ? {
          unloaded: asNumber(delivery.unloaded_quantity) ?? 0,
          damaged: asNumber(delivery.damaged_quantity) ?? 0,
          missing: asNumber(delivery.missing_quantity) ?? 0,
          notes: delivery.notes,
          latitude: delivery.latitude,
          longitude: delivery.longitude,
          recordedAt: delivery.recorded_at,
        }
      : null,
    latestLocation: latest
      ? {
          latitude: latest.latitude,
          longitude: latest.longitude,
          receivedAt: latest.server_received_at,
          source: latest.source,
        }
      : null,
    documents: (data.documents ?? []).map((document) => ({
      id: document.id,
      kind: document.kind as DocumentKind,
      name: document.file_name,
      url: docUrls.get(document.storage_path) ?? null,
    })),
    threshold: session.profile.ocrConfidenceThreshold,
    suspiciousKm: session.profile.suspiciousKm,
    timezone,
    photoCount: data.trip_photos?.length ?? 0,
  };
}

export async function driverHome() {
  const { supabase, profile, driver } = await requireDriver();
  const { data, error } = await supabase
    .from("trips")
    .select(tripListSelect + ", expected_departure")
    .eq("driver_id", driver.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  const trips = await withPlannedKm(((data ?? []) as unknown as TripListRow[]).map(mapTripList));
  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("registration_number, vehicle_type")
    .eq("assigned_driver_id", driver.id)
    .maybeSingle();
  return {
    name: profile.fullName,
    trips,
    vehicle: vehicle?.registration_number ?? null,
    vehicleType: vehicle?.vehicle_type ?? null,
    timezone: profile.timezone,
  };
}

export async function reportTrips(filters: { from?: string; to?: string; driverId?: string; status?: string }) {
  const { supabase, profile } = await requireOwner();
  let query = supabase
    .from("trips")
    .select(
      "id, trip_code, status, loading_location, delivery_location, start_km, end_km, total_km, created_at, actual_completion, drivers(profiles(full_name)), vehicles(registration_number)",
    )
    .order("created_at", { ascending: false })
    .limit(500);
  const status = filters.status || "completed";
  if (status !== "all") query = query.eq("status", status);
  if (filters.driverId) query = query.eq("driver_id", filters.driverId);
  if (filters.from) query = query.gte("created_at", filters.from);
  if (filters.to) query = query.lt("created_at", filters.to);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((row) => {
    const driver = one(row.drivers as TripListRow["drivers"]);
    const account = one(driver?.profiles ?? null);
    const vehicle = one(row.vehicles as TripListRow["vehicles"]);
    return {
      id: row.id,
      code: row.trip_code,
      driver: account?.full_name ?? "—",
      vehicle: vehicle?.registration_number ?? "—",
      loadingLocation: row.loading_location,
      deliveryLocation: row.delivery_location,
      startKm: asNumber(row.start_km),
      endKm: asNumber(row.end_km),
      totalKm: asNumber(row.total_km),
      status: row.status as TripStatus,
      createdAt: row.created_at,
      completedAt: row.actual_completion,
    };
  });
  const totalKm = rows.reduce((sum, row) => sum + (row.totalKm ?? 0), 0);
  return { rows, totalKm, timezone: profile.timezone };
}

export async function assignmentOptions() {
  const [drivers, vehicles] = await Promise.all([listDrivers(), listVehicles()]);
  return {
    drivers: drivers.filter((driver) => driver.status === "active"),
    vehicles: vehicles.filter((vehicle) => vehicle.status === "available" || vehicle.status === "on_trip"),
    allDrivers: drivers,
    allVehicles: vehicles,
  };
}
