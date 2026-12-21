import { connection, NextResponse } from "next/server";
import { reportTrips } from "@/lib/data/records";
import { addDays, zonedInputToIso } from "@/lib/format";
import { requireOwner } from "@/lib/auth";

function cell(value: string | number | null) {
  const text = value == null ? "" : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  await connection();
  const { profile } = await requireOwner();
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const report = await reportTrips({
    from: from ? zonedInputToIso(`${from}T00:00`, profile.timezone) : undefined,
    to: to ? zonedInputToIso(`${addDays(to, 1)}T00:00`, profile.timezone) : undefined,
    driverId: url.searchParams.get("driver") || undefined,
    status: url.searchParams.get("status") || "completed",
  });
  const header = ["Trip", "Driver", "Vehicle", "Loading", "Destination", "Starting KM", "Ending KM", "Total KM", "Status", "Created"];
  const lines = [
    header.map(cell).join(","),
    ...report.rows.map((row) =>
      [
        row.code,
        row.driver,
        row.vehicle,
        row.loadingLocation,
        row.deliveryLocation,
        row.startKm,
        row.endKm,
        row.totalKm,
        row.status,
        row.createdAt,
      ]
        .map(cell)
        .join(","),
    ),
  ];
  return new NextResponse(lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": "attachment; filename=\"ndl-trips.csv\"",
      "cache-control": "private, no-store",
    },
  });
}
