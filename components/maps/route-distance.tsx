"use client";

import { useEffect, useState } from "react";
import { formatKm } from "@/lib/format";
import { googleMapsDirUrl } from "@/lib/maps";

export function RouteDistance({ from, to }: { from: string; to: string }) {
  const [km, setKm] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = from.trim().length >= 3 && to.trim().length >= 3;

  useEffect(() => {
    if (!ready) {
      setKm(null);
      setMinutes(null);
      setError(null);
      return;
    }
    let stopped = false;
    setError(null);
    void fetch(`/api/distance?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then(async (response) => {
        const payload = (await response.json()) as { km?: number; minutes?: number; error?: string };
        if (!response.ok || payload.km == null) throw new Error(payload.error ?? "The distance could not be calculated.");
        if (!stopped) {
          setKm(payload.km);
          setMinutes(payload.minutes ?? null);
        }
      })
      .catch((caught) => {
        if (!stopped) setError(caught instanceof Error ? caught.message : "The distance could not be calculated.");
      });
    return () => {
      stopped = true;
    };
  }, [from, to, ready]);

  if (!ready) return null;

  return (
    <div className="rounded-lg border border-border bg-card px-3 py-3">
      {km != null ? (
        <>
          <p className="text-lg font-semibold tracking-tight">{formatKm(km)} KM to go</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {from} → {to}
            {minutes ? ` · about ${minutes} min` : ""}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{error ?? "Calculating trip distance…"}</p>
      )}
      <a className="mt-2 inline-flex text-sm font-medium" href={googleMapsDirUrl(from, to)} target="_blank" rel="noreferrer">
        Open route in Google Maps
      </a>
    </div>
  );
}
