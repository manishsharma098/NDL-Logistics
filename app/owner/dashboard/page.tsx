import Link from "next/link";
import { Suspense } from "react";
import { markNoticesRead } from "@/lib/actions/trips";
import { TripTable } from "@/components/trips/trip-table";
import { PageHeader, PageSkeleton, StatGrid } from "@/components/ui/page";
import { getDashboard } from "@/lib/data/records";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const data = await getDashboard();
  return (
    <>
      <PageHeader title="Dashboard" description="A short view of the fleet and the latest trips." />
      <StatGrid
        items={[
          { label: "Total vehicles", value: data.vehicles },
          { label: "Total drivers", value: data.drivers },
          { label: "Active trips", value: data.activeTrips },
          { label: "Completed trips", value: data.completedTrips },
        ]}
      />
      {data.reviewCount > 0 ? (
        <p className="mt-4 text-sm">
          <Link href="/owner/trips?status=pending_review" className="font-medium text-primary">
            {data.reviewCount} trip{data.reviewCount === 1 ? "" : "s"} waiting for review
          </Link>
        </p>
      ) : null}
      {data.notices.length > 0 ? (
        <div className="mt-4 rounded-xl border border-border bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium">Updates</h2>
            <form action={markNoticesRead}>
              <button className="text-sm text-primary">Mark read</button>
            </form>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {data.notices.map((notice) => (
              <li key={notice.id}>
                {notice.tripId ? (
                  <Link href={`/owner/trips/${notice.tripId}`} className="font-medium">
                    {notice.title}
                  </Link>
                ) : (
                  <span className="font-medium">{notice.title}</span>
                )}
                <span className="text-muted-foreground"> · {notice.body}</span>
                <span className="block text-xs text-muted-foreground">{formatDateTime(notice.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <h2 className="mt-8 mb-3 text-sm font-medium">Recent trips</h2>
      <TripTable
        trips={data.recent}
        hrefBase="/owner/trips"
        emptyTitle="No trips yet"
        emptyBody="Create a trip when a driver and vehicle are ready."
      />
    </>
  );
}
