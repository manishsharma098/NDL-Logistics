import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentUpload } from "@/components/forms/document-upload";
import { VehicleForm } from "@/components/forms/entity-forms";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { documentLabel } from "@/types/domain";
import { getVehicle, listDrivers } from "@/lib/data/records";
import { formatDateTime } from "@/lib/format";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Vehicle" };

export default function VehiclePage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VehicleContent params={props.params} />
    </Suspense>
  );
}

async function VehicleContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile } = await requireOwner();
  const [vehicle, drivers] = await Promise.all([getVehicle(id), listDrivers()]);
  if (!vehicle) notFound();
  return (
    <>
      <PageHeader
        title={vehicle.number}
        description={`${vehicle.type} · ${vehicle.makeModel}`}
        action={
          <Link href="/owner/vehicles" className="text-sm text-muted-foreground">
            All vehicles
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel className="p-5">
          <VehicleForm vehicle={vehicle} drivers={drivers} />
        </Panel>
        <Panel className="p-5">
          <h2 className="text-sm font-medium">Documents</h2>
          <div className="mt-3 space-y-2 text-sm">
            {vehicle.documents.length === 0 ? <p className="text-muted-foreground">No documents yet.</p> : null}
            {vehicle.documents.map((document) => (
              <p key={document.id}>
                {document.url ? (
                  <a className="text-primary" href={document.url} target="_blank" rel="noreferrer">
                    {documentLabel[document.kind]} · {document.name}
                  </a>
                ) : (
                  document.name
                )}
                <span className="text-muted-foreground"> · {formatDateTime(document.createdAt, profile.timezone)}</span>
              </p>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <DocumentUpload kind="rc" label="RC" vehicleId={vehicle.id} />
            <DocumentUpload kind="insurance" label="Insurance" vehicleId={vehicle.id} />
            <DocumentUpload kind="fitness" label="Fitness" vehicleId={vehicle.id} />
          </div>
        </Panel>
      </div>
    </>
  );
}
