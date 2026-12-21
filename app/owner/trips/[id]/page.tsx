import { Suspense } from "react";
import { OwnerTrip } from "@/components/trips/owner-trip";
import { PageSkeleton } from "@/components/ui/page";
import { assignmentOptions, getTrip } from "@/lib/data/records";

export const metadata = { title: "Trip" };

export default function TripPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TripContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TripContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const tab = typeof query.tab === "string" ? query.tab : "overview";
  const [trip, options] = await Promise.all([getTrip(id), assignmentOptions()]);
  return <OwnerTrip trip={trip} tab={tab} drivers={options.allDrivers} vehicles={options.allVehicles} />;
}
