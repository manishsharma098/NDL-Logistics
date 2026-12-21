import Link from "next/link";
import { Suspense } from "react";
import { DriverForm } from "@/components/forms/entity-forms";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { listVehicles } from "@/lib/data/records";

export const metadata = { title: "Add driver" };

export default function NewDriverPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewDriver />
    </Suspense>
  );
}

async function NewDriver() {
  const vehicles = await listVehicles();
  return (
    <>
      <PageHeader
        title="Add driver"
        description="The driver signs in with this mobile number and the password you choose."
        action={
          <Link href="/owner/drivers" className="text-sm text-muted-foreground">
            Back
          </Link>
        }
      />
      <Panel className="p-5">
        <DriverForm vehicles={vehicles} />
      </Panel>
    </>
  );
}
