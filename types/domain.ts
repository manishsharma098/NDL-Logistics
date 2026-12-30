export const goodsUnits = ["kg", "tonne", "quintal", "piece", "box", "bag", "litre"] as const;
export type GoodsUnit = (typeof goodsUnits)[number];

export const timeZones = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "UTC",
] as const;
export type TimeZone = (typeof timeZones)[number];

export const vehicleTypes = ["Truck", "Trailer", "Pickup", "Van", "Container", "Tanker"] as const;

export type Role = "owner" | "driver";
export type AccountStatus = "active" | "inactive";
export type VehicleStatus = "available" | "on_trip" | "maintenance" | "inactive";
export type TripStatus = "assigned" | "in_progress" | "pending_review" | "completed" | "cancelled";
export type PhotoStage =
  | "empty_vehicle"
  | "loading"
  | "unloading"
  | "departure_meter"
  | "final_meter";
export type MeterKind = "start" | "end";
export type MeterStatus = "extracted" | "confirmed" | "needs_review" | "owner_approved" | "rejected";
export type DocumentKind = "rc" | "insurance" | "fitness" | "invoice" | "challan" | "profile_photo";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export type SessionProfile = {
  id: string;
  companyId: string;
  role: Role;
  fullName: string;
  phone: string | null;
  email: string | null;
  status: AccountStatus;
  companyName: string;
  timezone: TimeZone;
  suspiciousKm: number;
  ocrConfidenceThreshold: number;
};

export type TripListItem = {
  id: string;
  code: string;
  driver: string;
  vehicle: string;
  loadingLocation: string;
  deliveryLocation: string;
  startKm: number | null;
  endKm: number | null;
  totalKm: number | null;
  plannedKm: number | null;
  status: TripStatus;
};

export type DriverRecord = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string;
  licence: string;
  licenceExpiry: string;
  status: AccountStatus;
  profileId: string;
  vehicleId: string | null;
  vehicleNumber: string | null;
  photoUrl: string | null;
};

export type VehicleRecord = {
  id: string;
  number: string;
  type: string;
  makeModel: string;
  capacity: string;
  status: VehicleStatus;
  driverId: string | null;
  driverName: string | null;
};

export type TripPhoto = {
  id: string;
  stage: PhotoStage;
  url: string | null;
  receivedAt: string;
  latitude: number | null;
  longitude: number | null;
};

export type MeterReading = {
  id: string;
  kind: MeterKind;
  extracted: number | null;
  proposed: number | null;
  confidence: number;
  status: MeterStatus;
  rawText: string;
  receivedAt: string;
  active: boolean;
  photoId: string;
  photoUrl: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type TripDetail = {
  id: string;
  code: string;
  status: TripStatus;
  loadingLocation: string;
  deliveryLocation: string;
  expectedDeparture: string;
  expectedArrival: string;
  actualDeparture: string | null;
  actualCompletion: string | null;
  notes: string | null;
  cancelReason: string | null;
  startKm: number | null;
  endKm: number | null;
  totalKm: number | null;
  plannedKm: number | null;
  plannedMinutes: number | null;
  kmFlagged: boolean;
  kmFlagReason: string | null;
  driver: { id: string; name: string; phone: string | null; licence: string };
  vehicle: { id: string; number: string; type: string; makeModel: string };
  goods: {
    name: string;
    quantity: number;
    weight: number;
    unit: GoodsUnit;
    confirmedAt: string | null;
  } | null;
  photos: TripPhoto[];
  readings: MeterReading[];
  delivery: {
    unloaded: number;
    damaged: number;
    missing: number;
    notes: string | null;
    latitude: number;
    longitude: number;
    recordedAt: string;
  } | null;
  latestLocation: {
    latitude: number;
    longitude: number;
    receivedAt: string;
    source: string;
  } | null;
  documents: { id: string; kind: DocumentKind; name: string; url: string | null }[];
  threshold: number;
  suspiciousKm: number;
  timezone: TimeZone;
  photoCount: number;
};

export type DashboardData = {
  vehicles: number;
  drivers: number;
  activeTrips: number;
  completedTrips: number;
  recent: TripListItem[];
  notices: { id: string; title: string; body: string; tripId: string | null; createdAt: string }[];
  reviewCount: number;
};

export const tripStatusLabel: Record<TripStatus, string> = {
  assigned: "Assigned",
  in_progress: "In progress",
  pending_review: "Needs review",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const vehicleStatusLabel: Record<VehicleStatus, string> = {
  available: "Available",
  on_trip: "On trip",
  maintenance: "Maintenance",
  inactive: "Inactive",
};

export const photoStageLabel: Record<PhotoStage, string> = {
  empty_vehicle: "Empty vehicle",
  loading: "Goods loading",
  unloading: "Unloading",
  departure_meter: "Starting KM",
  final_meter: "Final KM",
};

export const unitLabel: Record<GoodsUnit, string> = {
  kg: "kg",
  tonne: "tonne",
  quintal: "quintal",
  piece: "piece",
  box: "box",
  bag: "bag",
  litre: "litre",
};

export const documentLabel: Record<DocumentKind, string> = {
  rc: "RC",
  insurance: "Insurance",
  fitness: "Fitness certificate",
  invoice: "Invoice",
  challan: "Challan",
  profile_photo: "Profile photo",
};
