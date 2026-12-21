import Link from "next/link";
import { Suspense } from "react";
import { VehicleForm } from "@/components/forms/entity-forms";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { listDrivers } from "@/lib/data/records";

export const metadata = { title: "Add vehicle" };

export default function NewVehiclePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewVehicle />
    </Suspense>
  );
}

async function NewVehicle() {
  const drivers = await listDrivers();
  return (
    <>
      <PageHeader
        title="Add vehicle"
        action={
          <Link href="/owner/vehicles" className="text-sm text-muted-foreground">
            Back
          </Link>
        }
      />
      <Panel className="p-5">
        <VehicleForm drivers={drivers} />
      </Panel>
    </>
  );
}
