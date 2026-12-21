import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentUpload } from "@/components/forms/document-upload";
import { DriverForm, DriverPasswordForm } from "@/components/forms/entity-forms";
import { DriverStatusButton } from "@/components/forms/driver-status";
import { TripTable } from "@/components/trips/trip-table";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { getDriver, listVehicles, tripsForDriver } from "@/lib/data/records";
import { formatDate, formatPhone, licenceState } from "@/lib/format";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Driver" };

export default function DriverPage(props: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DriverContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function DriverContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { profile } = await requireOwner();
  const [driver, vehicles, trips] = await Promise.all([getDriver(id), listVehicles(), tripsForDriver(id)]);
  if (!driver) notFound();
  const state = licenceState(driver.licenceExpiry, profile.timezone);

  return (
    <>
      <PageHeader
        title={driver.name}
        description={`${formatPhone(driver.phone)} · ${driver.status === "active" ? "Active" : "Inactive"}`}
        action={
          <Link href="/owner/drivers" className="text-sm text-muted-foreground">
            All drivers
          </Link>
        }
      />
      {query.notice === "vehicle" ? (
        <p className="mb-4 text-sm text-[#e51e31]">The driver was created, but the vehicle could not be assigned. Choose one below.</p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-4">
          <Panel className="p-5">
            <div className="flex items-center gap-3">
              {driver.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={driver.photoUrl} alt="" className="size-14 rounded-full object-cover" />
              ) : (
                <div className="flex size-14 items-center justify-center rounded-full bg-secondary text-sm font-medium text-primary">
                  {driver.name.slice(0, 1)}
                </div>
              )}
              <div className="text-sm">
                <p>{driver.address}</p>
                <p className="mt-1 text-muted-foreground">
                  Licence {driver.licence} · expires {formatDate(driver.licenceExpiry)}
                  {state === "expired" ? " · expired" : state === "expiring" ? " · expiring soon" : ""}
                </p>
              </div>
            </div>
            <div className="mt-4">
              <DocumentUpload kind="profile_photo" label="Upload profile photo" driverId={driver.id} accept="image/*" />
            </div>
            <div className="mt-4">
              <DriverStatusButton id={driver.id} status={driver.status} />
            </div>
          </Panel>
          <Panel className="p-5">
            <h2 className="mb-3 text-sm font-medium">Password</h2>
            <DriverPasswordForm driverId={driver.id} />
          </Panel>
        </div>
        <Panel className="p-5">
          <h2 className="mb-4 text-sm font-medium">Details</h2>
          <DriverForm driver={driver} vehicles={vehicles} />
        </Panel>
      </div>
      <h2 className="mt-8 mb-3 text-sm font-medium">Trip history</h2>
      <TripTable trips={trips} hrefBase="/owner/trips" emptyTitle="No trips" emptyBody="Trips assigned to this driver will show here." />
    </>
  );
}
