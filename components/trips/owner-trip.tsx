import Link from "next/link";
import { GoogleMap } from "@/components/maps/google-map";
import { googleMapsDirEmbedUrl, googleMapsDirUrl } from "@/lib/maps";
import { DocumentUpload } from "@/components/forms/document-upload";
import { TripForm } from "@/components/forms/entity-forms";
import { CancelTrip, LiveRefresh, ReadingApproval, TripReview } from "@/components/trips/owner-controls";
import { MeterEvidence } from "@/components/trips/meter-evidence";
import { Alert } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { TripBadge } from "@/components/ui/status-badge";
import { formatDateTime, formatKm, formatQuantity, percent } from "@/lib/format";
import { isoToZonedInput } from "@/lib/format";
import { activeReading, displayedMeterKm } from "@/lib/trips/readiness";
import { documentLabel, photoStageLabel, unitLabel, type DriverRecord, type PhotoStage, type TripDetail, type VehicleRecord } from "@/types/domain";

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "photos", label: "Photos" },
  { id: "readings", label: "KM readings" },
  { id: "delivery", label: "Delivery" },
] as const;

export function OwnerTrip({
  trip,
  tab,
  drivers,
  vehicles,
}: {
  trip: TripDetail;
  tab: string;
  drivers: DriverRecord[];
  vehicles: VehicleRecord[];
}) {
  const current = tabs.some((item) => item.id === tab) ? tab : "overview";
  return (
    <div className="space-y-5">
      <LiveRefresh active={trip.status === "in_progress" || trip.status === "pending_review"} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{trip.code}</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            {trip.loadingLocation} → {trip.deliveryLocation}
          </h1>
        </div>
        <TripBadge status={trip.status} />
      </div>
      {trip.kmFlagged && trip.kmFlagReason ? <Alert tone="warning">{trip.kmFlagReason}</Alert> : null}
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={`/owner/trips/${trip.id}?tab=${item.id}`}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm ${current === item.id ? "bg-secondary font-medium text-white" : "bg-card text-muted-foreground"}`}
          >
            {item.label}
          </Link>
        ))}
      </div>
      {current === "overview" ? <Overview trip={trip} drivers={drivers} vehicles={vehicles} /> : null}
      {current === "photos" ? <Photos trip={trip} /> : null}
      {current === "readings" ? <Readings trip={trip} /> : null}
      {current === "delivery" ? <Delivery trip={trip} /> : null}
    </div>
  );
}

function Overview({
  trip,
  drivers,
  vehicles,
}: {
  trip: TripDetail;
  drivers: DriverRecord[];
  vehicles: VehicleRecord[];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <Panel className="p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <Info label="Driver" value={`${trip.driver.name}${trip.driver.phone ? ` · ${trip.driver.phone}` : ""}`} />
          <Info label="Licence" value={trip.driver.licence} />
          <Info label="Vehicle" value={`${trip.vehicle.number} · ${trip.vehicle.makeModel}`} />
          <Info label="Goods" value={trip.goods ? `${trip.goods.name}, ${formatQuantity(trip.goods.quantity)} ${unitLabel[trip.goods.unit]}, ${formatQuantity(trip.goods.weight)} ${unitLabel[trip.goods.unit]}` : "—"} />
          <Info label="Expected departure" value={formatDateTime(trip.expectedDeparture, trip.timezone)} />
          <Info label="Expected arrival" value={formatDateTime(trip.expectedArrival, trip.timezone)} />
          <Info label="Started" value={formatDateTime(trip.actualDeparture, trip.timezone)} />
          <Info label="Completed" value={formatDateTime(trip.actualCompletion, trip.timezone)} />
          <Info label="Starting KM" value={formatKm(trip.startKm)} />
          <Info label="Ending KM" value={formatKm(trip.endKm)} />
          <Info label="KM to go" value={trip.plannedKm != null ? `${formatKm(trip.plannedKm)} KM` : "—"} />
          <Info label="Total KM" value={formatKm(trip.totalKm)} />
          <Info label="Latest location" value={trip.latestLocation ? `${trip.latestLocation.latitude.toFixed(5)}, ${trip.latestLocation.longitude.toFixed(5)}` : "No location yet"} />
        </dl>
        <div className="mt-4 rounded-lg border border-border px-3 py-3">
          <p className="text-lg font-semibold tracking-tight">
            {trip.plannedKm != null ? `${formatKm(trip.plannedKm)} KM to go` : "Trip distance unavailable"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {trip.loadingLocation} → {trip.deliveryLocation}
            {trip.plannedMinutes ? ` · about ${trip.plannedMinutes} min` : ""}
          </p>
          <a
            className="mt-2 inline-flex text-sm font-medium"
            href={googleMapsDirUrl(trip.loadingLocation, trip.deliveryLocation)}
            target="_blank"
            rel="noreferrer"
          >
            Open route in Google Maps
          </a>
        </div>
        <div className="mt-4 overflow-hidden rounded-lg border border-border">
          <iframe
            title="Trip route"
            src={googleMapsDirEmbedUrl(trip.loadingLocation, trip.deliveryLocation)}
            className="h-56 w-full bg-muted"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <GoogleMap query={trip.loadingLocation} title="Loading location" />
          <GoogleMap query={trip.deliveryLocation} title="Delivery location" />
        </div>
        {trip.latestLocation ? (
          <div className="mt-4 space-y-2">
            <GoogleMap latitude={trip.latestLocation.latitude} longitude={trip.latestLocation.longitude} title="Latest vehicle location" />
            <p className="text-sm text-muted-foreground">Updated {formatDateTime(trip.latestLocation.receivedAt, trip.timezone)}</p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Location is recorded while the driver keeps the trip page open. Background tracking needs the future driver app.
          </p>
        )}
        {trip.notes ? <p className="mt-4 text-sm text-muted-foreground">{trip.notes}</p> : null}
        {trip.cancelReason ? <p className="mt-4 text-sm">Cancelled: {trip.cancelReason}</p> : null}
      </Panel>
      <div className="space-y-4">
        <Panel className="p-5">
          <h2 className="text-sm font-medium">Documents</h2>
          <div className="mt-3 space-y-2 text-sm">
            {trip.documents.length === 0 ? <p className="text-muted-foreground">No invoice or challan yet.</p> : null}
            {trip.documents.map((document) => (
              <p key={document.id}>
                {document.url ? (
                  <a className="text-primary" href={document.url} target="_blank" rel="noreferrer">
                    {documentLabel[document.kind]} · {document.name}
                  </a>
                ) : (
                  document.name
                )}
              </p>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <DocumentUpload kind="invoice" label="Add invoice" tripId={trip.id} />
            <DocumentUpload kind="challan" label="Add challan" tripId={trip.id} />
          </div>
        </Panel>
        {trip.status === "pending_review" ? (
          <Panel className="p-5">
            <h2 className="text-sm font-medium">Review distance</h2>
            <div className="mt-3">
              <TripReview tripId={trip.id} endKm={trip.endKm} />
            </div>
          </Panel>
        ) : null}
        {trip.status !== "completed" && trip.status !== "cancelled" ? (
          <Panel className="p-5">
            <h2 className="text-sm font-medium">Cancel trip</h2>
            <div className="mt-3">
              <CancelTrip tripId={trip.id} />
            </div>
          </Panel>
        ) : null}
      </div>
      {trip.status === "assigned" ? (
        <Panel className="p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-medium">Update trip</h2>
          <TripForm
            drivers={drivers.filter((driver) => driver.status === "active" || driver.id === trip.driver.id)}
            vehicles={vehicles}
            timezone={trip.timezone}
            trip={{
              id: trip.id,
              driverId: trip.driver.id,
              vehicleId: trip.vehicle.id,
              loadingLocation: trip.loadingLocation,
              deliveryLocation: trip.deliveryLocation,
              goodsName: trip.goods?.name ?? "",
              quantity: trip.goods?.quantity ?? 1,
              weight: trip.goods?.weight ?? 1,
              unit: trip.goods?.unit ?? "kg",
              expectedDeparture: isoToZonedInput(trip.expectedDeparture, trip.timezone),
              expectedArrival: isoToZonedInput(trip.expectedArrival, trip.timezone),
              notes: trip.notes ?? "",
              lockAssignment: trip.photoCount > 0,
            }}
          />
        </Panel>
      ) : null}
    </div>
  );
}

function meterKm(trip: TripDetail, reading: TripDetail["readings"][number] | undefined) {
  return displayedMeterKm(reading, trip.threshold);
}

function drivenKm(trip: TripDetail, endKm: number | null) {
  if (trip.totalKm != null) return trip.totalKm;
  if (trip.startKm != null && endKm != null && endKm >= trip.startKm) return endKm - trip.startKm;
  return null;
}

function Photos({ trip }: { trip: TripDetail }) {
  const stages: PhotoStage[] = ["empty_vehicle", "loading", "unloading"];
  const meterStages: PhotoStage[] = ["departure_meter", "final_meter"];
  const visibleStages = [
    ...stages,
    ...meterStages.filter((stage) => trip.photos.some((photo) => photo.stage === stage)),
  ];
  return (
    <div className="space-y-4">
      {visibleStages.map((stage) => {
        const photos = trip.photos.filter((photo) => photo.stage === stage);
        const meter = stage === "departure_meter" || stage === "final_meter";
        return (
          <Panel key={stage} className="p-5">
            <h2 className="text-sm font-medium">{photoStageLabel[stage]}</h2>
            {photos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No photo yet.</p> : null}
            {meter ? (
              <div className="mt-3 space-y-5">
                {photos.map((photo) => {
                  const reading = trip.readings.find((item) => item.photoId === photo.id);
                  const km = meterKm(trip, reading);
                  const saved = reading?.status === "confirmed" || reading?.status === "owner_approved";
                  return (
                    <div key={photo.id}>
                      <MeterEvidence
                        photoUrl={photo.url}
                        alt={photoStageLabel[stage]}
                        km={km}
                        saved={saved}
                        latitude={photo.latitude ?? reading?.latitude ?? null}
                        longitude={photo.longitude ?? reading?.longitude ?? null}
                        drivenKm={stage === "final_meter" ? drivenKm(trip, km) : trip.totalKm}
                      />
                      <p className="mt-2 text-xs text-muted-foreground">{formatDateTime(photo.receivedAt, trip.timezone)}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo) => (
                  <figure key={photo.id}>
                    {photo.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo.url} alt={photoStageLabel[stage]} className="aspect-[4/3] w-full rounded-lg object-cover" />
                    ) : (
                      <div className="aspect-[4/3] rounded-lg bg-muted" />
                    )}
                    <figcaption className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(photo.receivedAt, trip.timezone)}
                      {photo.latitude != null && photo.longitude != null
                        ? ` · ${photo.latitude.toFixed(4)}, ${photo.longitude.toFixed(4)}`
                        : ""}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </Panel>
        );
      })}
    </div>
  );
}

function Readings({ trip }: { trip: TripDetail }) {
  const start = activeReading(trip.readings, "start");
  const end = activeReading(trip.readings, "end");
  return (
    <div className="space-y-4">
      <Panel className="grid gap-4 p-5 text-sm sm:grid-cols-3">
        <Info label="Starting KM" value={formatKm(trip.startKm)} />
        <Info label="Ending KM" value={formatKm(trip.endKm)} />
        <Info label="Total KM" value={formatKm(trip.totalKm)} />
      </Panel>
      {[start, end].filter(Boolean).map((reading) =>
        reading ? (
          <Panel key={reading.id} className="p-5">
            <h2 className="text-sm font-medium">{reading.kind === "start" ? "Starting reading" : "Final reading"}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Detected {formatKm(reading.extracted)} · Driver entered {formatKm(reading.proposed)} · Confidence {percent(reading.confidence)} · {reading.status.replaceAll("_", " ")}
            </p>
            <MeterEvidence
              photoUrl={reading.photoUrl}
              alt="Odometer reading"
              km={meterKm(trip, reading)}
              saved={reading.status === "confirmed" || reading.status === "owner_approved"}
              latitude={reading.latitude}
              longitude={reading.longitude}
              drivenKm={reading.kind === "end" ? drivenKm(trip, meterKm(trip, reading)) : trip.totalKm}
            />
            {reading.status === "needs_review" ? <ReadingApproval reading={reading} /> : null}
          </Panel>
        ) : null,
      )}
      <Panel className="p-5">
        <h2 className="text-sm font-medium">Reading history</h2>
        <div className="mt-3 space-y-2 text-sm">
          {trip.readings.length === 0 ? <p className="text-muted-foreground">No readings yet.</p> : null}
          {trip.readings.map((reading) => (
            <p key={reading.id} className="text-muted-foreground">
              {formatDateTime(reading.receivedAt, trip.timezone)} · {reading.kind} · detected {formatKm(reading.extracted)} · entered {formatKm(reading.proposed)} · {reading.status.replaceAll("_", " ")}
              {reading.active ? "" : " · replaced"}
            </p>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function Delivery({ trip }: { trip: TripDetail }) {
  return (
    <Panel className="p-5 text-sm">
      {trip.delivery ? (
        <>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Info label="Unloaded" value={formatQuantity(trip.delivery.unloaded)} />
            <Info label="Damaged" value={formatQuantity(trip.delivery.damaged)} />
            <Info label="Missing" value={formatQuantity(trip.delivery.missing)} />
            <Info label="Recorded" value={formatDateTime(trip.delivery.recordedAt, trip.timezone)} />
            <Info label="Location" value={`${trip.delivery.latitude.toFixed(5)}, ${trip.delivery.longitude.toFixed(5)}`} />
            <Info label="Notes" value={trip.delivery.notes || "—"} />
          </dl>
          <div className="mt-4">
            <GoogleMap latitude={trip.delivery.latitude} longitude={trip.delivery.longitude} title="Delivery location" />
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">Delivery details have not been entered.</p>
      )}
    </Panel>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium text-foreground">{value}</dd>
    </div>
  );
}
