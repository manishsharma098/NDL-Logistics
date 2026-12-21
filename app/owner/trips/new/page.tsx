import Link from "next/link";
import { Suspense } from "react";
import { TripForm } from "@/components/forms/entity-forms";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { assignmentOptions } from "@/lib/data/records";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Create trip" };

export default function NewTripPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewTrip />
    </Suspense>
  );
}

async function NewTrip() {
  const { profile } = await requireOwner();
  const options = await assignmentOptions();
  return (
    <>
      <PageHeader
        title="Create trip"
        description="The driver cannot create trips. Assignment stays with you."
        action={
          <Link href="/owner/trips" className="text-sm text-muted-foreground">
            Back
          </Link>
        }
      />
      <Panel className="p-5">
        {options.drivers.length === 0 || options.vehicles.filter((vehicle) => vehicle.status === "available").length === 0 ? (
          <p className="text-sm text-muted-foreground">Add an active driver and an available vehicle before creating a trip.</p>
        ) : (
          <TripForm
            drivers={options.drivers}
            vehicles={options.vehicles.filter((vehicle) => vehicle.status === "available")}
            timezone={profile.timezone}
          />
        )}
      </Panel>
    </>
  );
}
