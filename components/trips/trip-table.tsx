import Link from "next/link";
import { EmptyState, Panel } from "@/components/ui/page";
import { TripBadge } from "@/components/ui/status-badge";
import { formatKm } from "@/lib/format";
import type { TripListItem } from "@/types/domain";

export function TripTable({
  trips,
  hrefBase,
  emptyTitle = "No trips yet",
  emptyBody = "Trips will appear here once they are created.",
}: {
  trips: TripListItem[];
  hrefBase: string;
  emptyTitle?: string;
  emptyBody?: string;
}) {
  if (trips.length === 0) return <EmptyState title={emptyTitle} body={emptyBody} />;

  return (
    <>
      <div className="space-y-3 md:hidden">
        {trips.map((trip) => (
          <Panel key={trip.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{trip.code}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {trip.loadingLocation} → {trip.deliveryLocation}
                </p>
                <p className="mt-2 text-sm font-medium">
                  {trip.plannedKm != null ? `${formatKm(trip.plannedKm)} KM to go` : "Distance unavailable"}
                </p>
              </div>
              <TripBadge status={trip.status} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Driver</dt>
                <dd>{trip.driver}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Vehicle</dt>
                <dd>{trip.vehicle}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Total KM</dt>
                <dd>{formatKm(trip.totalKm)}</dd>
              </div>
            </dl>
            <Link href={`${hrefBase}/${trip.id}`} className="mt-3 inline-flex text-sm font-medium text-primary">
              Open trip
            </Link>
          </Panel>
        ))}
      </div>
      <Panel className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
            <tr>
              {["Trip ID", "Driver", "Vehicle number", "Loading location", "Destination", "KM to go", "Starting KM", "Ending KM", "Total KM", "Status", "Action"].map(
                (heading) => (
                  <th key={heading} className="px-4 py-3 font-medium">
                    {heading}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {trips.map((trip) => (
              <tr key={trip.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 font-medium">{trip.code}</td>
                <td className="px-4 py-3">{trip.driver}</td>
                <td className="px-4 py-3">{trip.vehicle}</td>
                <td className="px-4 py-3">{trip.loadingLocation}</td>
                <td className="px-4 py-3">{trip.deliveryLocation}</td>
                <td className="px-4 py-3">{trip.plannedKm != null ? `${formatKm(trip.plannedKm)} KM` : "—"}</td>
                <td className="px-4 py-3">{formatKm(trip.startKm)}</td>
                <td className="px-4 py-3">{formatKm(trip.endKm)}</td>
                <td className="px-4 py-3">{formatKm(trip.totalKm)}</td>
                <td className="px-4 py-3">
                  <TripBadge status={trip.status} />
                </td>
                <td className="px-4 py-3">
                  <Link href={`${hrefBase}/${trip.id}`} className="font-medium text-primary">
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}
