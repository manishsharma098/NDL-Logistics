import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (publicEnv()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  const next = url.searchParams.get("next") === "inactive" ? "/login?error=inactive" : "/login";
  return NextResponse.redirect(new URL(next, url.origin));
}
