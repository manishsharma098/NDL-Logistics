import Link from "next/link";
import { Suspense } from "react";
import { DriverWorkflow } from "@/components/trips/driver-workflow";
import { PageSkeleton } from "@/components/ui/page";
import { getTrip } from "@/lib/data/records";

export const metadata = { title: "Trip" };

export default function DriverTripPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DriverTrip params={props.params} />
    </Suspense>
  );
}

async function DriverTrip({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const trip = await getTrip(id);
  return (
    <>
      <Link href="/driver/dashboard" className="mb-4 inline-flex text-sm text-muted-foreground">
        All trips
      </Link>
      <DriverWorkflow trip={trip} />
    </>
  );
}
