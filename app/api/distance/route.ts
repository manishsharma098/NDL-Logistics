import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { allowRate } from "@/lib/rate-limit";
import { plannedRoute, type RoutePoint } from "@/lib/routing";

function point(lat: string | null, lng: string | null): RoutePoint | null {
  if (lat == null || lng == null || lat.trim() === "" || lng.trim() === "") return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session?.profile || session.profile.status !== "active") {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const limit = await allowRate(`distance:${session.profile.id}`, 80, 3600);
  if (!limit.ok) return NextResponse.json({ error: limit.error }, { status: 429 });

  const url = new URL(request.url);
  const from = url.searchParams.get("from")?.trim() ?? "";
  const to = url.searchParams.get("to")?.trim() ?? "";
  if (from.length < 3 || to.length < 3) {
    return NextResponse.json({ error: "Enter both locations." }, { status: 400 });
  }

  const route = await plannedRoute(
    from,
    to,
    point(url.searchParams.get("fromLat"), url.searchParams.get("fromLng")),
    point(url.searchParams.get("toLat"), url.searchParams.get("toLng")),
  );
  if (!route) return NextResponse.json({ error: "The distance could not be calculated." }, { status: 502 });
  return NextResponse.json(route);
}
