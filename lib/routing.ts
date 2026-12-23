import "server-only";
import { cacheLife } from "next/cache";

export type PlannedRoute = {
  km: number;
  minutes: number;
};

type NominatimPlace = {
  lat?: string;
  lon?: string;
};

async function geocode(query: string) {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`,
    {
      headers: {
        accept: "application/json",
        "user-agent": "NDL-Logistics/1.0 (trip distance lookup)",
      },
      cache: "no-store",
    },
  );
  if (!response.ok) return null;
  const results = (await response.json()) as NominatimPlace[];
  const latitude = Number(results[0]?.lat);
  const longitude = Number(results[0]?.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

export async function plannedRoute(from: string, to: string): Promise<PlannedRoute | null> {
  "use cache";
  cacheLife("days");

  const start = from.trim();
  const end = to.trim();
  if (start.length < 3 || end.length < 3) return null;

  try {
    const origin = await geocode(start);
    const destination = await geocode(end);
    if (!origin || !destination) return null;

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
  } catch {
    return null;
  }
}
