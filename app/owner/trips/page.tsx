import Link from "next/link";
import { Suspense } from "react";
import { TripTable } from "@/components/trips/trip-table";
import { Button } from "@/components/ui/button";
import { PageHeader, PageSkeleton } from "@/components/ui/page";
import { listTrips } from "@/lib/data/records";
import { tripStatusLabel, type TripStatus } from "@/types/domain";

export const metadata = { title: "Trips" };

export default function TripsPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TripsContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TripsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "all";
  const trips = await listTrips({ q, status });
  return (
    <>
      <PageHeader
        title="Trips"
        description="Create a trip, assign a driver and vehicle, then follow the evidence."
        action={
          <Button asChild>
            <Link href="/owner/trips/new">Create trip</Link>
          </Button>
        }
      />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row" method="get">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search trip or location"
          className="h-11 flex-1 rounded-lg border border-border bg-card px-3 text-foreground"
        />
        <select name="status" defaultValue={status} className="h-11 rounded-lg border border-border bg-card px-3 text-foreground">
          <option value="all">All statuses</option>
          {(Object.keys(tripStatusLabel) as TripStatus[]).map((item) => (
            <option key={item} value={item}>
              {tripStatusLabel[item]}
            </option>
          ))}
        </select>
        <button className="h-11 rounded-lg border border-border bg-card px-4 text-sm text-foreground">Filter</button>
      </form>
      <TripTable trips={trips} hrefBase="/owner/trips" />
    </>
  );
}
