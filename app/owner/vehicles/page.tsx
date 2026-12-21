import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { VehicleBadge } from "@/components/ui/status-badge";
import { listVehicles } from "@/lib/data/records";

export const metadata = { title: "Vehicles" };

export default function VehiclesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VehiclesContent />
    </Suspense>
  );
}

async function VehiclesContent() {
  const vehicles = await listVehicles();
  return (
    <>
      <PageHeader
        title="Vehicles"
        description="Keep registration, capacity, and assignment up to date."
        action={
          <Button asChild>
            <Link href="/owner/vehicles/new">Add vehicle</Link>
          </Button>
        }
      />
      {vehicles.length === 0 ? (
        <Panel className="px-6 py-12 text-center text-sm text-muted-foreground">No vehicles yet.</Panel>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {vehicles.map((vehicle) => (
              <Panel key={vehicle.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{vehicle.number}</p>
                    <p className="text-sm text-muted-foreground">
                      {vehicle.type} · {vehicle.makeModel}
                    </p>
                  </div>
                  <VehicleBadge status={vehicle.status} />
                </div>
                <p className="mt-2 text-sm">{vehicle.driverName ?? "No driver"} · {vehicle.capacity}</p>
                <Link href={`/owner/vehicles/${vehicle.id}`} className="mt-3 inline-flex text-sm font-medium text-primary">
                  View
                </Link>
              </Panel>
            ))}
          </div>
          <Panel className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  {["Number", "Type", "Make / model", "Capacity", "Driver", "Status", ""].map((heading) => (
                    <th key={heading} className="px-4 py-3 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vehicles.map((vehicle) => (
                  <tr key={vehicle.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium">{vehicle.number}</td>
                    <td className="px-4 py-3">{vehicle.type}</td>
                    <td className="px-4 py-3">{vehicle.makeModel}</td>
                    <td className="px-4 py-3">{vehicle.capacity}</td>
                    <td className="px-4 py-3">{vehicle.driverName ?? "—"}</td>
                    <td className="px-4 py-3">
                      <VehicleBadge status={vehicle.status} />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/owner/vehicles/${vehicle.id}`} className="font-medium text-primary">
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
