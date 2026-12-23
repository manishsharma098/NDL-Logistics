import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { asNumber, one } from "@/lib/utils";
import type { SessionProfile, TimeZone } from "@/types/domain";
import { timeZones } from "@/types/domain";

function asTimeZone(value: unknown): TimeZone {
  return timeZones.includes(value as TimeZone) ? (value as TimeZone) : "Asia/Kolkata";
}

export const getSessionContext = cache(async () => {
  if (!publicEnv()) return null;
  // Supabase compares Date.now() with the session expiry. Keep that read out of the prerender.
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select(
      "id, company_id, role, full_name, phone, email, status, companies(name, timezone, suspicious_km, ocr_confidence_threshold)",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!data) return { supabase, user, profile: null as SessionProfile | null };

  const company = one(
    data.companies as
      | {
          name: string;
          timezone: string;
          suspicious_km: number | string;
          ocr_confidence_threshold: number | string;
        }
      | {
          name: string;
          timezone: string;
          suspicious_km: number | string;
          ocr_confidence_threshold: number | string;
        }[]
      | null,
  );

  const profile: SessionProfile = {
    id: data.id,
    companyId: data.company_id,
    role: data.role,
    fullName: data.full_name,
    phone: data.phone,
    email: data.email,
    status: data.status,
    companyName: company?.name ?? "NDL Logistics",
    timezone: asTimeZone(company?.timezone),
    suspiciousKm: asNumber(company?.suspicious_km) ?? 1500,
    ocrConfidenceThreshold: asNumber(company?.ocr_confidence_threshold) ?? 0.72,
  };

  return { supabase, user, profile };
});

export const requireOwner = cache(async () => {
  const session = await getSessionContext();
  if (!session?.user) redirect("/login");
  if (!session.profile || session.profile.status !== "active") redirect("/auth/sign-out?next=inactive");
  if (session.profile.role !== "owner") redirect("/driver/dashboard");
  return { supabase: session.supabase, user: session.user, profile: session.profile };
});

export const requireDriver = cache(async () => {
  const session = await getSessionContext();
  if (!session?.user) redirect("/login");
  if (!session.profile || session.profile.status !== "active") redirect("/auth/sign-out?next=inactive");
  if (session.profile.role !== "driver") redirect("/owner/dashboard");

  const { data } = await session.supabase
    .from("drivers")
    .select("id, address, licence_number, licence_expiry, photo_path")
    .eq("profile_id", session.profile.id)
    .maybeSingle();

  if (!data) redirect("/auth/sign-out?next=inactive");
  return {
    supabase: session.supabase,
    user: session.user,
    profile: session.profile,
    driver: data as {
      id: string;
      address: string;
      licence_number: string;
      licence_expiry: string;
      photo_path: string | null;
    },
  };
});
