import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { allowRate } from "@/lib/rate-limit";
import { plannedRoute } from "@/lib/routing";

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

  const route = await plannedRoute(from, to);
  if (!route) return NextResponse.json({ error: "The distance could not be calculated." }, { status: 502 });
  return NextResponse.json(route);
}
