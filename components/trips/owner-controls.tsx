"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveReading, approveTrip, cancelTrip, returnTrip } from "@/lib/actions/trips";
import { Alert, Field, Input, Textarea } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import type { MeterReading } from "@/types/domain";

export function LiveRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => router.refresh(), 60000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}

export function ReadingApproval({ reading }: { reading: MeterReading }) {
  const [value, setValue] = useState(reading.proposed?.toString() ?? reading.extracted?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (reading.status !== "needs_review") return null;
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setMessage(null);
        startTransition(async () => {
          const result = await approveReading({ readingId: reading.id, value });
          if (!result.ok) setError(result.error);
          else setMessage(result.message ?? "Approved.");
        });
      }}
    >
      {error ? <Alert>{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <Field label="Approved KM">
        <Input inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Approve reading"}
      </Button>
    </form>
  );
}

export function TripReview({ tripId, endKm }: { tripId: string; endKm: number | null }) {
  const [value, setValue] = useState(endKm?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-4">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          startTransition(async () => {
            const result = await approveTrip({ tripId, endKm: value });
            if (!result.ok) setError(result.error);
            else setMessage(result.message ?? "Approved.");
          });
        }}
      >
        {error ? <Alert>{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        <Field label="Final KM to approve">
          <Input inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} />
        </Field>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" disabled={pending}>
            Approve and complete
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await returnTrip(tripId);
                if (!result.ok) setError(result.error);
                else setMessage(result.message ?? "Sent back.");
              });
            }}
          >
            Send back to driver
          </Button>
        </div>
      </form>
    </div>
  );
}

export function CancelTrip({ tripId }: { tripId: string }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await cancelTrip({ tripId, reason });
          if (!result.ok) setError(result.error);
          else setMessage(result.message ?? "Cancelled.");
        });
      }}
    >
      {error ? <Alert>{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <Field label="Reason for cancelling">
        <Textarea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Cancelling…" : "Cancel trip"}
      </Button>
    </form>
  );
}
