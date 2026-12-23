"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmGoods, confirmReading, finishTrip, saveDelivery, startTrip } from "@/lib/actions/trips";
import { LiveCamera } from "@/components/camera/live-camera";
import { GoogleMap } from "@/components/maps/google-map";
import { LocationPicker } from "@/components/maps/location-picker";
import { googleMapsDirEmbedUrl, googleMapsDirUrl } from "@/lib/maps";
import { Alert, Field, Input, Textarea } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/page";
import { TripBadge } from "@/components/ui/status-badge";
import { blobToJpeg } from "@/lib/images";
import { activeReading, tripChecklist } from "@/lib/trips/readiness";
import { readPosition, type DevicePosition } from "@/lib/tracking/position";
import { formatDateTime, formatKm, formatQuantity } from "@/lib/format";
import { photoStageLabel, unitLabel, type PhotoStage, type TripDetail } from "@/types/domain";

export function DriverWorkflow({ trip }: { trip: TripDetail }) {
  const checklist = tripChecklist(trip);
  const startReading = activeReading(trip.readings, "start");
  const endReading = activeReading(trip.readings, "end");

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{trip.code}</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight">
              {trip.loadingLocation}
              <span className="text-muted-foreground"> → </span>
              {trip.deliveryLocation}
            </h1>
          </div>
          <TripBadge status={trip.status} />
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {trip.vehicle.number} · {trip.goods ? `${trip.goods.name}, ${formatQuantity(trip.goods.quantity)} ${unitLabel[trip.goods.unit]}` : "Goods not set"}
        </p>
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
      </Panel>

      {trip.status === "cancelled" ? (
        <Alert>This trip was cancelled{trip.cancelReason ? `: ${trip.cancelReason}` : "."}</Alert>
      ) : null}
      {trip.status === "pending_review" ? (
        <Alert tone="warning">The distance needs the owner to check it. You do not need to change anything unless they send it back.</Alert>
      ) : null}
      {trip.status === "completed" ? (
        <Alert tone="success">
          Trip complete. Total distance {formatKm(trip.totalKm)} KM.
        </Alert>
      ) : null}

      {trip.status === "assigned" ? (
        <>
          <PhotoStep tripId={trip.id} stage="empty_vehicle" photos={trip.photos.filter((photo) => photo.stage === "empty_vehicle")} done={checklist.empty} hint="Photograph the empty vehicle before loading." />
          <PhotoStep tripId={trip.id} stage="loading" photos={trip.photos.filter((photo) => photo.stage === "loading")} done={checklist.loading} hint="Photograph the goods as they are loaded. You can add more than one." />
          <GoodsStep trip={trip} done={checklist.goods} />
          <MeterStep trip={trip} kind="start" reading={startReading} />
          <StartStep trip={trip} checklist={checklist} />
        </>
      ) : null}

      {trip.status === "in_progress" ? (
        <>
          <LocationNote tripId={trip.id} />
          <Panel className="p-4 text-sm">
            <p>Started {formatDateTime(trip.actualDeparture, trip.timezone)}</p>
            <p className="mt-1">Starting KM {formatKm(trip.startKm)}</p>
          </Panel>
          <PhotoStep tripId={trip.id} stage="unloading" photos={trip.photos.filter((photo) => photo.stage === "unloading")} done={checklist.unloading} hint="Photograph the goods being unloaded." />
          <DeliveryStep trip={trip} />
          <MeterStep trip={trip} kind="end" reading={endReading} />
          <FinishStep trip={trip} enabled={checklist.canFinish} flagged={checklist.flagged} distance={checklist.distance} />
        </>
      ) : null}
    </div>
  );
}

function PhotoStep({
  tripId,
  stage,
  photos,
  done,
  hint,
}: {
  tripId: string;
  stage: PhotoStage;
  photos: TripDetail["photos"];
  done: boolean;
  hint: string;
}) {
  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-medium">{photoStageLabel[stage]}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{hint} Take a live photo, or choose a photo if you are testing.</p>
        </div>
        {done ? <span className="text-sm font-medium text-primary">Done</span> : null}
      </div>
      <PhotoGrid photos={photos} alt={photoStageLabel[stage]} />
      <CaptureButton tripId={tripId} stage={stage} label={done ? "Add another photo" : "Take photo"} />
    </Panel>
  );
}

function PhotoGrid({ photos, alt }: { photos: TripDetail["photos"]; alt: string }) {
  if (photos.length === 0) return null;
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {photos.map((photo) =>
        photo.url ? (
          <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
            {/* Signed URLs are private and short-lived, so they are not passed through the image optimizer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={alt} className="aspect-[4/3] w-full rounded-lg object-cover" />
          </a>
        ) : (
          <div key={photo.id} className="flex aspect-[4/3] items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
            Photo saved
          </div>
        ),
      )}
    </div>
  );
}

function CaptureButton({ tripId, stage, label }: { tripId: string; stage: PhotoStage; label: string }) {
  const router = useRouter();
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const meter = stage === "departure_meter" || stage === "final_meter";

  async function upload(blob: Blob) {
    setPending(true);
    setError(null);
    try {
      const jpeg = await blobToJpeg(blob);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(jpeg));
      const position = await readPosition(meter);
      const body = new FormData();
      body.set("photo", jpeg, "capture.jpg");
      body.set("stage", stage);
      if (position) {
        body.set("latitude", String(position.latitude));
        body.set("longitude", String(position.longitude));
        if (position.accuracy != null) body.set("accuracy", String(position.accuracy));
      }
      const response = await fetch(`/api/trips/${tripId}/photos`, { method: "POST", body });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "The photo could not be saved.");
      if (payload?.error) setError(payload.error);
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The photo could not be saved.");
    } finally {
      setPending(false);
    }
  }

  function openCamera() {
    const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (phone) cameraInput.current?.click();
    else setOpen(true);
  }

  return (
    <div className="mt-4 space-y-2">
      {error ? <Alert>{error}</Alert> : null}
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Preview of the captured inspection photo" className="max-h-56 w-full rounded-lg object-cover" />
      ) : null}
      <Button type="button" size="lg" className="w-full" onClick={openCamera} disabled={pending}>
        {pending ? "Saving photo…" : label}
      </Button>
      <Button type="button" size="lg" variant="outline" className="w-full" onClick={() => galleryInput.current?.click()} disabled={pending}>
        Choose photo
      </Button>
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      {open ? (
        <LiveCamera
          onClose={() => setOpen(false)}
          onCapture={(blob) => {
            setOpen(false);
            void upload(blob);
          }}
        />
      ) : null}
    </div>
  );
}

function GoodsStep({ trip, done }: { trip: TripDetail; done: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (!trip.goods) return <Alert>Goods details are missing. Ask the owner to update this trip.</Alert>;
  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between">
        <h2 className="text-base font-medium">Goods</h2>
        {done ? <span className="text-sm font-medium text-primary">Confirmed</span> : null}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Name</dt>
          <dd>{trip.goods.name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Quantity</dt>
          <dd>
            {formatQuantity(trip.goods.quantity)} {unitLabel[trip.goods.unit]}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Weight</dt>
          <dd>
            {formatQuantity(trip.goods.weight)} {unitLabel[trip.goods.unit]}
          </dd>
        </div>
      </dl>
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {done ? null : (
        <Button
          type="button"
          size="lg"
          className="mt-4 w-full"
          disabled={pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await confirmGoods(trip.id);
              if (!result.ok) setError(result.error);
            });
          }}
        >
          {pending ? "Saving…" : "Goods match these details"}
        </Button>
      )}
    </Panel>
  );
}

function MeterStep({
  trip,
  kind,
  reading,
}: {
  trip: TripDetail;
  kind: "start" | "end";
  reading: ReturnType<typeof activeReading>;
}) {
  const stage: PhotoStage = kind === "start" ? "departure_meter" : "final_meter";
  const [value, setValue] = useState(reading?.extracted?.toString() ?? reading?.proposed?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const verified = reading?.status === "confirmed" || reading?.status === "owner_approved";
  const canEdit =
    reading != null &&
    ((kind === "start" && trip.status === "assigned") || (kind === "end" && trip.status === "in_progress"));

  useEffect(() => {
    setValue(reading?.extracted?.toString() ?? reading?.proposed?.toString() ?? "");
  }, [reading?.id, reading?.extracted, reading?.proposed]);

  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">{kind === "start" ? "Starting KM meter" : "Final KM meter"}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Photograph the odometer. The KM from the photo is saved automatically. Correct it if the number is wrong.
      </p>
      {reading?.photoUrl ? (
        <a href={reading.photoUrl} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={reading.photoUrl} alt="Odometer" className="mt-3 max-h-56 w-full rounded-lg object-cover" />
        </a>
      ) : null}
      {reading?.extracted != null ? (
        <p className="mt-4 text-3xl font-semibold tracking-tight">{formatKm(reading.extracted)}</p>
      ) : reading ? (
        <p className="mt-4 text-sm">The photo did not show a clear KM. Type the number from the meter in the box below.</p>
      ) : null}
      {verified && reading?.proposed != null ? (
        <p className="mt-3 text-sm text-primary">Saved KM {formatKm(reading.proposed)}</p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {canEdit && reading ? (
        <div className="mt-4 space-y-3">
          <Field label="KM on the meter">
            <Input inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} />
          </Field>
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={pending || value.trim() === ""}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await confirmReading({ readingId: reading.id, value });
                if (!result.ok) setError(result.error);
              });
            }}
          >
            {pending ? "Saving…" : "Save KM"}
          </Button>
        </div>
      ) : null}
      <CaptureButton tripId={trip.id} stage={stage} label={reading ? "Retake meter photo" : "Take meter photo"} />
    </Panel>
  );
}

function StartStep({
  trip,
  checklist,
}: {
  trip: TripDetail;
  checklist: ReturnType<typeof tripChecklist>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [position, setPosition] = useState<DevicePosition | null>(null);
  const missing = [
    !checklist.empty ? "empty vehicle photo" : null,
    !checklist.loading ? "loading photo" : null,
    !checklist.goods ? "goods confirmation" : null,
    !checklist.start ? "starting KM" : null,
  ].filter(Boolean);

  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">Start trip</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {missing.length > 0
          ? `Finish these first: ${missing.join(", ")}.`
          : "Allow location so Google Maps can show the exact start point."}
      </p>
      <div className="mt-3">
        <CurrentLocationMap onPosition={setPosition} />
      </div>
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <Button
        type="button"
        size="lg"
        className="mt-4 w-full"
        disabled={!checklist.canStart || pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            try {
              const next = position ?? (await readPosition(true));
              const result = await startTrip({
                tripId: trip.id,
                latitude: next?.latitude,
                longitude: next?.longitude,
              });
              if (!result.ok) setError(result.error);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "The trip could not be started.");
            }
          });
        }}
      >
        {pending ? "Starting…" : "Start trip"}
      </Button>
    </Panel>
  );
}

function DeliveryStep({ trip }: { trip: TripDetail }) {
  const [unloaded, setUnloaded] = useState(trip.delivery?.unloaded?.toString() ?? "");
  const [damaged, setDamaged] = useState(trip.delivery?.damaged?.toString() ?? "0");
  const [missing, setMissing] = useState(trip.delivery?.missing?.toString() ?? "0");
  const [notes, setNotes] = useState(trip.delivery?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [position, setPosition] = useState<DevicePosition | null>(
    trip.delivery ? { latitude: trip.delivery.latitude, longitude: trip.delivery.longitude, accuracy: null } : null,
  );

  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">Delivery</h2>
      <p className="mt-1 text-sm text-muted-foreground">Enter what was unloaded. Google Maps will show the exact delivery location.</p>
      <div className="mt-4 space-y-3">
        {error ? <Alert>{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        <Field label="Unloaded quantity">
          <Input inputMode="decimal" value={unloaded} onChange={(event) => setUnloaded(event.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Damaged">
            <Input inputMode="decimal" value={damaged} onChange={(event) => setDamaged(event.target.value)} />
          </Field>
          <Field label="Missing">
            <Input inputMode="decimal" value={missing} onChange={(event) => setMissing(event.target.value)} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        <CurrentLocationMap
          latitude={position?.latitude}
          longitude={position?.longitude}
          onPosition={setPosition}
        />
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={pending}
          onClick={() => {
            setError(null);
            setMessage(null);
            startTransition(async () => {
              try {
                const next = position ?? (await readPosition(true));
                const result = await saveDelivery({
                  tripId: trip.id,
                  unloadedQuantity: unloaded,
                  damagedQuantity: damaged,
                  missingQuantity: missing,
                  notes,
                  latitude: next?.latitude,
                  longitude: next?.longitude,
                });
                if (!result.ok) setError(result.error);
                else setMessage(result.message ?? "Delivery saved.");
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : "Delivery could not be saved.");
              }
            });
          }}
        >
          {pending ? "Saving…" : trip.delivery ? "Update delivery" : "Save delivery"}
        </Button>
      </div>
    </Panel>
  );
}

function FinishStep({
  trip,
  enabled,
  flagged,
  distance,
}: {
  trip: TripDetail;
  enabled: boolean;
  flagged: boolean;
  distance: number | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [position, setPosition] = useState<DevicePosition | null>(null);
  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">Finish trip</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {distance != null ? `Calculated distance ${formatKm(distance)} KM. ` : ""}
        {flagged ? "This distance is larger than usual. The trip will still complete." : "Unloading photos, delivery details, and the final KM are required."}
      </p>
      <div className="mt-3">
        <CurrentLocationMap onPosition={setPosition} />
      </div>
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <Button
        type="button"
        size="lg"
        className="mt-4 w-full"
        disabled={!enabled || pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            try {
              const next = position ?? (await readPosition(true));
              const result = await finishTrip({
                tripId: trip.id,
                latitude: next?.latitude,
                longitude: next?.longitude,
              });
              if (!result.ok) setError(result.error);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "The trip could not be finished.");
            }
          });
        }}
      >
        {pending ? "Finishing…" : "Finish trip"}
      </Button>
    </Panel>
  );
}

function CurrentLocationMap({
  latitude,
  longitude,
  onPosition,
}: {
  latitude?: number | null;
  longitude?: number | null;
  onPosition?: (position: DevicePosition) => void;
}) {
  const [position, setPosition] = useState<DevicePosition | null>(
    latitude != null && longitude != null ? { latitude, longitude, accuracy: null } : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState("");

  useEffect(() => {
    let stopped = false;
    void readPosition(true)
      .then((next) => {
        if (stopped || !next) return;
        setPosition(next);
        onPosition?.(next);
      })
      .catch((caught) => {
        if (!stopped) setError(caught instanceof Error ? caught.message : "Allow location access.");
      });
    return () => {
      stopped = true;
    };
  }, [onPosition]);

  return (
    <div className="space-y-2">
      {error ? <p className="text-sm text-muted-foreground">{error} Search the exact place on Google Maps instead.</p> : null}
      {position ? (
        <GoogleMap latitude={position.latitude} longitude={position.longitude} title="Current location" />
      ) : (
        <LocationPicker
          value={place}
          onChange={setPlace}
          placeholder="Search the exact place"
          onPlace={(selected) => {
            const next = { latitude: selected.latitude, longitude: selected.longitude, accuracy: null };
            setPosition(next);
            onPosition?.(next);
          }}
        />
      )}
    </div>
  );
}

function LocationNote({ tripId }: { tripId: string }) {
  const [note, setNote] = useState(
    "Location updates while this page stays open. A browser cannot keep tracking after the page closes or the phone locks.",
  );
  const [position, setPosition] = useState<DevicePosition | null>(null);

  useEffect(() => {
    let stopped = false;
    async function ping() {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        const next = await readPosition(true);
        if (!next) return;
        setPosition(next);
        const response = await fetch(`/api/trips/${tripId}/location`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(next),
        });
        if (!response.ok) {
          setNote("Location could not be sent. Keep this page open and allow location access.");
          return;
        }
        setNote(
          `Location sent at ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}. Tracking continues only while this page is open.`,
        );
      } catch {
        setNote("Allow location access to share the vehicle position while this page is open.");
      }
    }
    void ping();
    const timer = window.setInterval(() => void ping(), 60000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [tripId]);

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{note}</p>
      {position ? <GoogleMap latitude={position.latitude} longitude={position.longitude} title="Live vehicle location" /> : null}
    </div>
  );
}
