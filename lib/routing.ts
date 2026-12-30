import "server-only";
import { cacheLife } from "next/cache";
import { geocodePlace } from "@/lib/geocode";

export type PlannedRoute = {
  km: number;
  minutes: number;
};

export type RoutePoint = {
  latitude: number;
  longitude: number;
};

async function drivingRoute(origin: RoutePoint, destination: RoutePoint): Promise<PlannedRoute | null> {
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=false`,
    { cache: "no-store" },
  );
  if (!response.ok) return null;
  const payload = (await response.json()) as {
    code?: string;
    routes?: { distance?: number; duration?: number }[];
  };
  const meters = payload.routes?.[0]?.distance;
  const seconds = payload.routes?.[0]?.duration;
  if (payload.code !== "Ok" || meters == null || !Number.isFinite(meters)) return null;
  return {
    km: Math.max(1, Math.round(meters / 1000)),
    minutes: seconds != null && Number.isFinite(seconds) ? Math.max(1, Math.round(seconds / 60)) : 0,
  };
}

export async function plannedRoute(
  from: string,
  to: string,
  origin?: RoutePoint | null,
  destination?: RoutePoint | null,
): Promise<PlannedRoute | null> {
  "use cache";
  cacheLife("days");

  const start = from.trim();
  const end = to.trim();
  if (start.length < 3 || end.length < 3) return null;

  try {
    const fromPoint =
      origin && Number.isFinite(origin.latitude) && Number.isFinite(origin.longitude)
        ? origin
        : await geocodePlace(start);
    const toPoint =
      destination && Number.isFinite(destination.latitude) && Number.isFinite(destination.longitude)
        ? destination
        : await geocodePlace(end);
    if (!fromPoint || !toPoint) return null;
    return drivingRoute(fromPoint, toPoint);
  } catch {
    return null;
  }
}
