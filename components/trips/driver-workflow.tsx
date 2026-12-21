"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmGoods, confirmReading, finishTrip, saveDelivery, startTrip } from "@/lib/actions/trips";
import { LiveCamera } from "@/components/camera/live-camera";
import { Alert, Field, Input, Textarea } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/page";
import { TripBadge } from "@/components/ui/status-badge";
import { activeReading, tripChecklist } from "@/lib/trips/readiness";
import { readPosition } from "@/lib/tracking/position";
import { formatDateTime, formatKm, formatQuantity, percent } from "@/lib/format";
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
          <StartStep trip={trip} enabled={checklist.canStart} />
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
          <p className="mt-1 text-sm text-muted-foreground">{hint} On a laptop, use the webcam and allow the camera prompt.</p>
        </div>
        {done ? <span className="text-sm font-medium text-primary">Done</span> : null}
      </div>
      <PhotoGrid photos={photos} alt={photoStageLabel[stage]} />
      <CaptureButton tripId={tripId} stage={stage} label={done ? "Add another photo" : "Open camera"} />
    </Panel>
  );
}

function PhotoGrid({ photos, alt }: { photos: TripDetail["photos"]; alt: string }) {
  if (photos.length === 0) return null;
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {photos.map((photo) =>
        photo.url ? (
          // Signed URLs are private and short-lived, so they are not passed through the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={photo.id} src={photo.url} alt={alt} className="aspect-[4/3] w-full rounded-lg object-cover" />
        ) : null,
      )}
    </div>
  );
}

function CaptureButton({ tripId, stage, label }: { tripId: string; stage: PhotoStage; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const meter = stage === "departure_meter" || stage === "final_meter";

  async function upload(blob: Blob) {
    setPending(true);
    setError(null);
    try {
      const position = await readPosition(meter);
      const body = new FormData();
      body.set("photo", blob, "capture.jpg");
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
      setPreview(null);
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The photo could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4">
      {error ? (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {preview ? (
        <div className="mb-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Preview of the captured inspection photo" className="max-h-56 w-full rounded-lg object-cover" />
        </div>
      ) : null}
      <Button type="button" size="lg" className="w-full" onClick={() => setOpen(true)} disabled={pending}>
        {pending ? "Saving photo…" : label}
      </Button>
      {open ? (
        <LiveCamera
          onClose={() => setOpen(false)}
          onCapture={(blob) => {
            if (preview) URL.revokeObjectURL(preview);
            setPreview(URL.createObjectURL(blob));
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
  const low = reading != null && reading.extracted != null && reading.confidence < trip.threshold;
  const waiting = reading?.status === "needs_review";
  const verified = reading?.status === "confirmed" || reading?.status === "owner_approved";

  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">{kind === "start" ? "Starting KM meter" : "Final KM meter"}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Photograph the odometer. Check the number before continuing. A low-confidence or corrected number waits for the owner.
      </p>
      {reading?.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={reading.photoUrl} alt="Odometer" className="mt-3 max-h-56 w-full rounded-lg object-cover" />
      ) : null}
      {reading?.extracted != null ? (
        <p className="mt-4 text-3xl font-semibold tracking-tight">{formatKm(reading.extracted)}</p>
      ) : reading ? (
        <p className="mt-4 text-sm">No number was detected. Retake the photo, or the owner can enter it.</p>
      ) : null}
      {reading ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Confidence {percent(reading.confidence)}
          {low ? " · uncertain" : ""}
        </p>
      ) : null}
      {waiting ? <p className="mt-3 text-sm text-[#e51e31]">Waiting for the owner to approve this reading.</p> : null}
      {verified && reading?.proposed != null ? (
        <p className="mt-3 text-sm text-primary">Verified KM {formatKm(reading.proposed)}</p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {reading?.status === "extracted" ? (
        <div className="mt-4 space-y-3">
          <Field label="KM on the meter">
            <Input inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} />
          </Field>
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await confirmReading({ readingId: reading.id, value });
                if (!result.ok) setError(result.error);
              });
            }}
          >
            {pending ? "Checking…" : low || value !== String(reading.extracted ?? "") ? "Send for owner review" : "Confirm reading"}
          </Button>
        </div>
      ) : null}
      <CaptureButton tripId={trip.id} stage={stage} label={reading ? "Retake meter photo" : "Open camera"} />
    </Panel>
  );
}

function StartStep({ trip, enabled }: { trip: TripDetail; enabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">Start trip</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The button stays off until the empty vehicle, loading photos, goods, and starting KM are done. Allow location as well. A laptop can use its network location.
      </p>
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
              const position = await readPosition(true);
              const result = await startTrip({
                tripId: trip.id,
                latitude: position?.latitude,
                longitude: position?.longitude,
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

  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">Delivery</h2>
      <p className="mt-1 text-sm text-muted-foreground">Enter what was unloaded. Location is required.</p>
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
                const position = await readPosition(true);
                const result = await saveDelivery({
                  tripId: trip.id,
                  unloadedQuantity: unloaded,
                  damagedQuantity: damaged,
                  missingQuantity: missing,
                  notes,
                  latitude: position?.latitude,
                  longitude: position?.longitude,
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
  return (
    <Panel className="p-4">
      <h2 className="text-base font-medium">Finish trip</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {distance != null ? `Calculated distance ${formatKm(distance)} KM. ` : ""}
        {flagged ? "This distance is large, so the owner will review it before completion." : "Unloading photos, delivery details, and the final KM are required."}
      </p>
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
              const position = await readPosition(true);
              const result = await finishTrip({
                tripId: trip.id,
                latitude: position?.latitude,
                longitude: position?.longitude,
              });
              if (!result.ok) setError(result.error);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "The trip could not be finished.");
            }
          });
        }}
      >
        {pending ? "Finishing…" : flagged ? "Send for review" : "Finish trip"}
      </Button>
    </Panel>
  );
}

function LocationNote({ tripId }: { tripId: string }) {
  const [note, setNote] = useState(
    "Location updates while this page stays open. A browser cannot keep tracking after the page closes or the phone locks.",
  );

  useEffect(() => {
    let stopped = false;
    async function ping() {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        const position = await readPosition(true);
        const response = await fetch(`/api/trips/${tripId}/location`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(position),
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

  return <p className="text-sm text-muted-foreground">{note}</p>;
}
