import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { reversePlace, searchPlaces } from "@/lib/geocode";
import { allowRate } from "@/lib/rate-limit";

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
      return NextResponse.json({ places: await searchPlaces(query, 5) });
    }

    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      const place = await reversePlace(latitude, longitude);
      if (!place) return NextResponse.json({ error: "The place name could not be read." }, { status: 400 });
      return NextResponse.json({ place });
    }

    return NextResponse.json({ error: "Enter a place to search." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "The place could not be found." }, { status: 502 });
  }
}
