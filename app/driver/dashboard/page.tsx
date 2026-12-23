import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { TripBadge } from "@/components/ui/status-badge";
import { driverHome } from "@/lib/data/records";
import { formatKm } from "@/lib/format";

export const metadata = { title: "Trips" };

export default function DriverDashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DriverHome />
    </Suspense>
  );
}

async function DriverHome() {
  const home = await driverHome();
  const open = home.trips.find((trip) => trip.status === "assigned" || trip.status === "in_progress" || trip.status === "pending_review");
  const past = home.trips.filter((trip) => trip.id !== open?.id);
  return (
    <>
      <PageHeader title={`Hello, ${home.name.split(" ")[0]}`} description={home.vehicle ? `Vehicle ${home.vehicle}` : "No vehicle assigned yet."} />
      {open ? (
        <Panel className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">Current trip</p>
              <h2 className="mt-1 text-lg font-semibold">{open.code}</h2>
              <p className="mt-2 text-sm">
                {open.loadingLocation} → {open.deliveryLocation}
              </p>
              <p className="mt-3 text-lg font-semibold tracking-tight">
                {open.plannedKm != null ? `${formatKm(open.plannedKm)} KM to go` : "Distance unavailable"}
              </p>
            </div>
            <TripBadge status={open.status} />
          </div>
          <Link
            href={`/driver/trips/${open.id}`}
            className="mt-5 flex h-12 items-center justify-center rounded-lg bg-primary text-base font-medium text-primary-foreground"
          >
            Open trip
          </Link>
        </Panel>
      ) : (
        <Panel className="px-6 py-10 text-center">
          <h2 className="text-base font-medium">No trip is assigned</h2>
          <p className="mt-2 text-sm text-muted-foreground">Your owner will assign the next trip.</p>
        </Panel>
      )}
      {past.length > 0 ? (
        <div className="mt-6 space-y-3">
          <h2 className="text-sm font-medium">Earlier trips</h2>
          {past.map((trip) => (
            <Link key={trip.id} href={`/driver/trips/${trip.id}`} className="block rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">{trip.code}</span>
                <TripBadge status={trip.status} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {trip.loadingLocation} → {trip.deliveryLocation}
              </p>
            </Link>
          ))}
        </div>
      ) : null}
    </>
  );
}
