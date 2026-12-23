import { Suspense } from "react";
import Link from "next/link";
import { FleetArt } from "@/components/auth/fleet-art";
import { WhatsAppLink } from "@/components/whatsapp-link";
import { socialActions } from "@/lib/contact";
import { LoginForm } from "@/components/forms/login-form";
import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/paths";

export const metadata = { title: "Sign in" };

export default function LoginPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-sm text-white/60">Loading…</p>}>
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : "";
  const nextPath = safeNextPath(typeof params.next === "string" ? params.next : null) ?? undefined;
  const notice =
    error === "inactive"
      ? "That account is inactive."
      : error === "auth"
        ? "The sign-in link expired. Request a new one."
        : undefined;

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-8 px-5 py-8 lg:grid-cols-2 lg:gap-16 lg:px-10 lg:py-12">
      <section className="max-w-xl">
        <p className="text-sm font-semibold tracking-[0.18em] text-white/70 uppercase">NDL Logistics</p>
        <div className="mt-5 sm:mt-6">
          <FleetArt />
        </div>
        <h1 className="mt-5 max-w-lg text-4xl leading-[1.05] font-semibold tracking-tight sm:mt-6 sm:text-5xl lg:text-6xl">
          Inspect the trip.
          <span className="block">Trust the kilometres.</span>
        </h1>
        <p className="mt-4 max-w-md text-base leading-7 text-white/65 sm:text-lg">
          One sign-in for the fleet owner and the driver. Photos, meter readings, and delivery stay with the trip.
        </p>
      </section>

      <section className="w-full">
        <div className="rounded-[32px] border border-white/10 bg-[#1a1a1a] p-6 shadow-[0_30px_80px_rgba(0,0,0,0.35)] sm:p-8 lg:p-10">
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-2 mb-6 text-sm leading-6 text-white/55">
            Owners use email. Drivers use the mobile number from their fleet owner.
          </p>
          {publicEnv() ? (
            <LoginForm nextPath={nextPath} notice={notice} />
          ) : (
            <div className="text-sm leading-6 text-white/70">
              <p>Connect Supabase in `.env.local`, run the SQL migration, then create the owner account.</p>
            </div>
          )}
          <p className="mt-6 text-center text-sm text-white/45">
            Owner accounts are created by an administrator.{" "}
            <Link href="/forgot-password" className="text-white">
              Reset password
            </Link>
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {socialActions().map((action) =>
              action.name === "WhatsApp" ? (
                <WhatsAppLink key={action.name} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80">
                  {action.name}
                </WhatsAppLink>
              ) : (
                <a
                  key={action.name}
                  href={action.href}
                  {...(action.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80"
                >
                  {action.name}
                </a>
              ),
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
