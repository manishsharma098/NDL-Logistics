"use client";

import { useEffect, useId, useState } from "react";
import { GoogleMap } from "@/components/maps/google-map";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { readPosition } from "@/lib/tracking/position";
import type { PlaceSuggestion } from "@/lib/maps";

export function LocationPicker({
  value,
  onChange,
  onPlace,
  placeholder = "Search a place",
}: {
  value: string;
  onChange: (value: string) => void;
  onPlace?: (place: PlaceSuggestion) => void;
  placeholder?: string;
}) {
  const listId = useId();
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void fetch(`/api/places?q=${encodeURIComponent(text)}`)
        .then((response) => response.json())
        .then((payload: { places?: PlaceSuggestion[] }) => setSuggestions(payload.places ?? []))
        .catch(() => setSuggestions([]));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function useCurrentLocation() {
    setLocating(true);
    setError(null);
    try {
      const position = await readPosition(true);
      if (!position) throw new Error("Location could not be read.");
      const response = await fetch(`/api/places?lat=${position.latitude}&lng=${position.longitude}`);
      const payload = (await response.json()) as { place?: PlaceSuggestion; error?: string };
      if (!response.ok || !payload.place) throw new Error(payload.error ?? "The place name could not be read.");
      setCoords({ latitude: payload.place.latitude, longitude: payload.place.longitude });
      setQuery(payload.place.label);
      onChange(payload.place.label);
      onPlace?.(payload.place);
      setSuggestions([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Location could not be read.");
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="space-y-2">
      <Input
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        aria-controls={listId}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          setCoords(null);
          onChange(next);
        }}
      />
      {suggestions.length > 0 ? (
        <ul id={listId} className="overflow-hidden rounded-lg border border-border bg-card">
          {suggestions.map((place) => (
            <li key={`${place.latitude},${place.longitude},${place.label}`}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  setQuery(place.label);
                  setCoords({ latitude: place.latitude, longitude: place.longitude });
                  onChange(place.label);
                  onPlace?.(place);
                  setSuggestions([]);
                }}
              >
                {place.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Button type="button" variant="outline" className="w-full" disabled={locating} onClick={() => void useCurrentLocation()}>
        {locating ? "Finding location…" : "Use current location"}
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <GoogleMap query={value} latitude={coords?.latitude} longitude={coords?.longitude} title={value || "Selected location"} />
    </div>
  );
}
