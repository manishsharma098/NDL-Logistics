import Link from "next/link";
import { Suspense } from "react";
import { TripBadge } from "@/components/ui/status-badge";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { reportTrips, listDrivers } from "@/lib/data/records";
import { addDays, formatDateTime, formatKm, zonedInputToIso } from "@/lib/format";
import { requireOwner } from "@/lib/auth";
import { tripStatusLabel, type TripStatus } from "@/types/domain";

export const metadata = { title: "Trip reports" };

export default function ReportsPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportsContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ReportsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile } = await requireOwner();
  const params = await searchParams;
  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const driverId = typeof params.driver === "string" ? params.driver : "";
  const status = typeof params.status === "string" ? params.status : "completed";
  const drivers = await listDrivers();
  const report = await reportTrips({
    from: from ? zonedInputToIso(`${from}T00:00`, profile.timezone) : undefined,
    to: to ? zonedInputToIso(`${addDays(to, 1)}T00:00`, profile.timezone) : undefined,
    driverId: driverId || undefined,
    status,
  });
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (driverId) query.set("driver", driverId);
  if (status) query.set("status", status);

  return (
    <>
      <PageHeader
        title="Trip reports"
        description={`Total distance in this view: ${formatKm(report.totalKm)} KM.`}
        action={
          <Link href={`/api/reports/trips?${query.toString()}`} className="text-sm font-medium text-primary">
            Download CSV
          </Link>
        }
      />
      <form className="mb-4 grid gap-2 sm:grid-cols-5" method="get">
        <input type="date" name="from" defaultValue={from} className="h-11 rounded-lg border border-border bg-white px-3" />
        <input type="date" name="to" defaultValue={to} className="h-11 rounded-lg border border-border bg-white px-3" />
        <select name="driver" defaultValue={driverId} className="h-11 rounded-lg border border-border bg-white px-3">
          <option value="">All drivers</option>
          {drivers.map((driver) => (
            <option key={driver.id} value={driver.id}>
              {driver.name}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={status} className="h-11 rounded-lg border border-border bg-white px-3">
          <option value="all">All statuses</option>
          {(Object.keys(tripStatusLabel) as TripStatus[]).map((item) => (
            <option key={item} value={item}>
              {tripStatusLabel[item]}
            </option>
          ))}
        </select>
        <button className="h-11 rounded-lg bg-primary text-sm font-medium text-primary-foreground">Apply</button>
      </form>
      {report.rows.length === 0 ? (
        <Panel className="px-6 py-12 text-center text-sm text-muted-foreground">No trips match these filters.</Panel>
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                {["Trip", "Driver", "Vehicle", "Route", "Total KM", "Status", "Created"].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/owner/trips/${row.id}`} className="text-primary">
                      {row.code}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{row.driver}</td>
                  <td className="px-4 py-3">{row.vehicle}</td>
                  <td className="px-4 py-3">
                    {row.loadingLocation} → {row.deliveryLocation}
                  </td>
                  <td className="px-4 py-3">{formatKm(row.totalKm)}</td>
                  <td className="px-4 py-3">
                    <TripBadge status={row.status} />
                  </td>
                  <td className="px-4 py-3">{formatDateTime(row.createdAt, profile.timezone)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
