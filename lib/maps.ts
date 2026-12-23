export type PlaceSuggestion = {
  label: string;
  latitude: number;
  longitude: number;
};

export function googleMapsSearchUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function googleMapsCoordUrl(latitude: number, longitude: number) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

export function googleMapsEmbedUrl(query: string) {
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`;
}

export function googleMapsCoordEmbedUrl(latitude: number, longitude: number) {
  return googleMapsEmbedUrl(`${latitude},${longitude}`);
}
