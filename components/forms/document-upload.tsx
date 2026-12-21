"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/field";
import type { DocumentKind } from "@/types/domain";

export function DocumentUpload({
  kind,
  label,
  vehicleId,
  tripId,
  driverId,
  accept = "image/*,.pdf",
}: {
  kind: DocumentKind;
  label: string;
  vehicleId?: string;
  tripId?: string;
  driverId?: string;
  accept?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div>
      <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-muted">
        {pending ? "Uploading…" : label}
        <input
          type="file"
          accept={accept}
          className="sr-only"
          disabled={pending}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setPending(true);
            setError(null);
            const body = new FormData();
            body.set("file", file);
            body.set("kind", kind);
            if (vehicleId) body.set("vehicleId", vehicleId);
            if (tripId) body.set("tripId", tripId);
            if (driverId) body.set("driverId", driverId);
            const response = await fetch("/api/documents", { method: "POST", body });
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            setPending(false);
            if (!response.ok) {
              setError(payload?.error ?? "Upload failed.");
              return;
            }
            router.refresh();
          }}
        />
      </label>
      {error ? (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      ) : null}
    </div>
  );
}
