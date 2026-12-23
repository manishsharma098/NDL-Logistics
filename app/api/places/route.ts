import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { allowRate } from "@/lib/rate-limit";
import type { PlaceSuggestion } from "@/lib/maps";

type NominatimPlace = {
  display_name?: string;
  lat?: string;
  lon?: string;
};

function toPlace(item: NominatimPlace): PlaceSuggestion | null {
  const latitude = Number(item.lat);
  const longitude = Number(item.lon);
  const label = item.display_name?.trim() ?? "";
  if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { label: label.slice(0, 160), latitude, longitude };
}

async function nominatim(url: string) {
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "NDL-Logistics/1.0 (trip location lookup)",
    },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Place lookup failed");
  return response.json();
}

export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session?.profile || session.profile.status !== "active") {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const limit = await allowRate(`places:${session.profile.id}`, 60, 3600);
  if (!limit.ok) return NextResponse.json({ error: limit.error }, { status: 429 });

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim() ?? "";
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));

  try {
    if (query.length >= 3) {
      const results = (await nominatim(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`,
      )) as NominatimPlace[];
      return NextResponse.json({ places: results.map(toPlace).filter(Boolean) });
    }

    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      const result = (await nominatim(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
      )) as NominatimPlace;
      const place = toPlace({ ...result, lat: String(latitude), lon: String(longitude) });
      if (!place) return NextResponse.json({ error: "The place name could not be read." }, { status: 400 });
      return NextResponse.json({ place });
    }

    return NextResponse.json({ error: "Enter a place to search." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "The place could not be found." }, { status: 502 });
  }
}
