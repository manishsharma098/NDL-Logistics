"use client";

import { useEffect, useState } from "react";
import { formatKm } from "@/lib/format";
import { googleMapsDirEmbedUrl, googleMapsDirUrl, type PlaceSuggestion } from "@/lib/maps";

export function RouteDistance({
  from,
  to,
  fromPlace,
  toPlace,
}: {
  from: string;
  to: string;
  fromPlace?: PlaceSuggestion | null;
  toPlace?: PlaceSuggestion | null;
}) {
  const [km, setKm] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = from.trim().length >= 3 && to.trim().length >= 3;
  const fromLat = fromPlace?.latitude;
  const fromLng = fromPlace?.longitude;
  const toLat = toPlace?.latitude;
  const toLng = toPlace?.longitude;

  useEffect(() => {
    if (!ready) {
      setKm(null);
      setMinutes(null);
      setError(null);
      return;
    }
    let stopped = false;
    setError(null);
    const params = new URLSearchParams({ from, to });
    if (fromLat != null && fromLng != null) {
      params.set("fromLat", String(fromLat));
      params.set("fromLng", String(fromLng));
    }
    if (toLat != null && toLng != null) {
      params.set("toLat", String(toLat));
      params.set("toLng", String(toLng));
    }
    void fetch(`/api/distance?${params.toString()}`)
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
  }, [from, to, ready, fromLat, fromLng, toLat, toLng]);

  if (!ready) return null;

  const origin = fromPlace ? `${fromPlace.latitude},${fromPlace.longitude}` : from;
  const destination = toPlace ? `${toPlace.latitude},${toPlace.longitude}` : to;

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
      <a className="mt-2 inline-flex text-sm font-medium" href={googleMapsDirUrl(origin, destination)} target="_blank" rel="noreferrer">
        Open route in Google Maps
      </a>
      <div className="mt-3 overflow-hidden rounded-lg border border-border">
        <iframe
          title="Trip route"
          src={googleMapsDirEmbedUrl(origin, destination)}
          className="h-48 w-full bg-muted"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </div>
  );
}
