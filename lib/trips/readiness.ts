import type { MeterKind, MeterReading, PhotoStage, TripDetail } from "@/types/domain";

export function activeReading(readings: MeterReading[], kind: MeterKind) {
  return readings.find((reading) => reading.active && reading.kind === kind) ?? null;
}

export function displayedMeterKm(reading: MeterReading | null | undefined, threshold = 0.72) {
  if (!reading) return null;
  if (reading.proposed != null) return reading.proposed;
  if (reading.extracted != null && reading.confidence >= threshold) return reading.extracted;
  return null;
}

export function verifiedReading(readings: MeterReading[], kind: MeterKind, _threshold?: number) {
  const reading = activeReading(readings, kind);
  if (!reading || reading.proposed == null) return null;
  if (reading.status === "owner_approved" || reading.status === "confirmed") return reading;
  return null;
}

export function tripChecklist(trip: TripDetail) {
  const has = (stage: PhotoStage) => trip.photos.some((photo) => photo.stage === stage);
  const distance = trip.totalKm ?? trip.plannedKm;

  return {
    empty: has("empty_vehicle"),
    loading: has("loading"),
    goods: Boolean(trip.goods?.confirmedAt),
    unloading: has("unloading"),
    delivery: Boolean(trip.delivery),
    distance,
    flagged: distance != null && distance > trip.suspiciousKm,
    canStart:
      trip.status === "assigned" &&
      has("empty_vehicle") &&
      has("loading") &&
      Boolean(trip.goods?.confirmedAt),
    canFinish: trip.status === "in_progress" && has("unloading") && Boolean(trip.delivery),
  };
}
