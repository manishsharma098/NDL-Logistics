import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { listDrivers } from "@/lib/data/records";
import { formatDate, formatPhone, licenceState } from "@/lib/format";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Drivers" };

export default function DriversPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DriversContent />
    </Suspense>
  );
}

async function DriversContent() {
  const { profile } = await requireOwner();
  const drivers = await listDrivers();
  return (
    <>
      <PageHeader
        title="Drivers"
        description="Add drivers, assign a vehicle, and keep licence dates current."
        action={
          <Button asChild>
            <Link href="/owner/drivers/new">Add driver</Link>
          </Button>
        }
      />
      {drivers.length === 0 ? (
        <Panel className="px-6 py-12 text-center">
          <h2 className="text-base font-medium">No drivers yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">The first driver can sign in with the mobile number and password you set.</p>
        </Panel>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {drivers.map((driver) => (
              <Panel key={driver.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{driver.name}</p>
                    <p className="text-sm text-muted-foreground">{formatPhone(driver.phone)}</p>
                  </div>
                  <Licence expiry={driver.licenceExpiry} timeZone={profile.timezone} status={driver.status} />
                </div>
                <p className="mt-2 text-sm">{driver.vehicleNumber ?? "No vehicle"}</p>
                <Link href={`/owner/drivers/${driver.id}`} className="mt-3 inline-flex text-sm font-medium text-primary">
                  View
                </Link>
              </Panel>
            ))}
          </div>
          <Panel className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  {["Name", "Mobile", "Licence", "Expiry", "Vehicle", "Status", ""].map((heading) => (
                    <th key={heading} className="px-4 py-3 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {drivers.map((driver) => (
                  <tr key={driver.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium">{driver.name}</td>
                    <td className="px-4 py-3">{formatPhone(driver.phone)}</td>
                    <td className="px-4 py-3">{driver.licence}</td>
                    <td className="px-4 py-3">{formatDate(driver.licenceExpiry)}</td>
                    <td className="px-4 py-3">{driver.vehicleNumber ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Licence expiry={driver.licenceExpiry} timeZone={profile.timezone} status={driver.status} />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/owner/drivers/${driver.id}`} className="font-medium text-primary">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      )}
    </>
  );
}

function Licence({ expiry, timeZone, status }: { expiry: string; timeZone: string; status: string }) {
  const state = licenceState(expiry, timeZone);
  const label = status === "inactive" ? "Inactive" : state === "expired" ? "Licence expired" : state === "expiring" ? "Expiring" : "Active";
  return <span className="text-sm">{label}</span>;
}
