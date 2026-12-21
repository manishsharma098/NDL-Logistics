import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";

export async function updateSession(request: NextRequest) {
  const env = publicEnv();
  const path = request.nextUrl.pathname;

  if (!env) {
    if (path.startsWith("/owner") || path.startsWith("/driver")) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        Object.assign(cacheHeaders, headers);
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data.user;

  const redirectTo = (pathname: string, search = "") => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = search;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    Object.entries(cacheHeaders).forEach(([key, value]) => redirect.headers.set(key, value));
    return redirect;
  };

  if (path.startsWith("/auth")) return response;

  const needsAuth = path.startsWith("/owner") || path.startsWith("/driver");
  const isAuthPage = path === "/login" || path === "/forgot-password";

  if (!user && (needsAuth || path === "/")) return redirectTo("/login");
  if (!user) return response;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.status !== "active") {
    if (needsAuth || path === "/" || isAuthPage) return redirectTo("/auth/sign-out", "?next=inactive");
    return response;
  }

  const home = profile.role === "owner" ? "/owner/dashboard" : "/driver/dashboard";

  if (path === "/" || isAuthPage) return redirectTo(home);
  if (path.startsWith("/owner") && profile.role !== "owner") return redirectTo("/driver/dashboard");
  if (path.startsWith("/driver") && profile.role !== "driver") return redirectTo("/owner/dashboard");
  if (path === "/reset-password") return response;

  return response;
}
