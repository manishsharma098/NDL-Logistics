import "server-only";
import type { PlaceSuggestion } from "@/lib/maps";

export type NominatimPlace = {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  addresstype?: string;
  importance?: number;
  place_rank?: number;
  address?: { country_code?: string };
};

const LOCALITY = new Set([
  "city",
  "town",
  "village",
  "hamlet",
  "suburb",
  "neighbourhood",
  "quarter",
  "municipality",
  "locality",
  "isolated_dwelling",
]);

const NOMINATIM_HEADERS = {
  accept: "application/json",
  "user-agent": "NDL-Logistics/1.0 (trip location lookup)",
};

export function toPlace(item: NominatimPlace): PlaceSuggestion | null {
  const latitude = Number(item.lat);
  const longitude = Number(item.lon);
  const label = item.display_name?.trim() ?? "";
  if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { label: label.slice(0, 160), latitude, longitude };
}

function placeName(item: NominatimPlace) {
  return (item.name || item.display_name?.split(",")[0] || "").trim().toLowerCase();
}

function placeScore(item: NominatimPlace, query: string) {
  const q = query.trim().toLowerCase();
  const name = placeName(item);
  const type = item.addresstype || item.type || "";
  let score = 0;
  if (name === q) score += 80;
  else if (name.startsWith(q) || q.startsWith(name)) score += 40;
  else if ((item.display_name || "").toLowerCase().includes(q)) score += 15;
  if (LOCALITY.has(type)) score += 50;
  else if (type === "administrative") score += 5;
  else score += 20;
  if (item.address?.country_code === "in") score += 10;
  score += Number(item.importance || 0) * 20;
  score += Math.min(Number(item.place_rank || 0), 30) / 3;
  return score;
}

export function rankPlaces(results: NominatimPlace[], query: string) {
  return [...results].sort((left, right) => placeScore(right, query) - placeScore(left, query));
}

async function nominatim(url: string) {
  const response = await fetch(url, {
    headers: NOMINATIM_HEADERS,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Place lookup failed");
  return response.json();
}

export async function searchPlaces(query: string, limit = 5): Promise<PlaceSuggestion[]> {
  const text = query.trim();
  if (text.length < 3) return [];

  const india = (await nominatim(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=${limit}&countrycodes=in&q=${encodeURIComponent(text)}`,
  )) as NominatimPlace[];
  const results =
    india.length > 0
      ? india
      : ((await nominatim(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=${limit}&q=${encodeURIComponent(text)}`,
        )) as NominatimPlace[]);

  return rankPlaces(results, text)
    .map(toPlace)
    .filter((place): place is PlaceSuggestion => place != null)
    .slice(0, limit);
}

export async function geocodePlace(query: string): Promise<PlaceSuggestion | null> {
  const places = await searchPlaces(query, 8);
  return places[0] ?? null;
}

export async function reversePlace(latitude: number, longitude: number): Promise<PlaceSuggestion | null> {
  const result = (await nominatim(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
  )) as NominatimPlace;
  return toPlace({ ...result, lat: String(latitude), lon: String(longitude) });
}
