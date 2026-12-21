import type { MeterKind, MeterReading, PhotoStage, TripDetail } from "@/types/domain";

export function activeReading(readings: MeterReading[], kind: MeterKind) {
  return readings.find((reading) => reading.active && reading.kind === kind) ?? null;
}

export function verifiedReading(readings: MeterReading[], kind: MeterKind, threshold: number) {
  const reading = activeReading(readings, kind);
  if (!reading || reading.proposed == null) return null;
  if (reading.status === "owner_approved") return reading;
  if (reading.status === "confirmed" && reading.confidence >= threshold) return reading;
  return null;
}

export function tripChecklist(trip: TripDetail) {
  const has = (stage: PhotoStage) => trip.photos.some((photo) => photo.stage === stage);
  const start = verifiedReading(trip.readings, "start", trip.threshold);
  const end = verifiedReading(trip.readings, "end", trip.threshold);
  const distance =
    trip.startKm != null && end?.proposed != null
      ? end.proposed - trip.startKm
      : start?.proposed != null && end?.proposed != null
        ? end.proposed - start.proposed
        : null;

  return {
    empty: has("empty_vehicle"),
    loading: has("loading"),
    goods: Boolean(trip.goods?.confirmedAt),
    start: Boolean(start),
    unloading: has("unloading"),
    delivery: Boolean(trip.delivery),
    end: Boolean(end),
    distance,
    flagged: distance != null && distance > trip.suspiciousKm,
    canStart:
      trip.status === "assigned" &&
      has("empty_vehicle") &&
      has("loading") &&
      Boolean(trip.goods?.confirmedAt) &&
      Boolean(start),
    canFinish:
      trip.status === "in_progress" &&
      has("unloading") &&
      Boolean(trip.delivery) &&
      Boolean(end) &&
      trip.startKm != null &&
      (end?.proposed ?? -1) >= trip.startKm,
  };
}
