import { googleMapsCoordEmbedUrl, googleMapsCoordUrl, googleMapsEmbedUrl, googleMapsSearchUrl } from "@/lib/maps";

export function GoogleMap({
  query,
  latitude,
  longitude,
  title = "Google Map",
}: {
  query?: string;
  latitude?: number | null;
  longitude?: number | null;
  title?: string;
}) {
  const hasCoords = latitude != null && longitude != null;
  const place = query?.trim() ?? "";
  if (!hasCoords && place.length < 3) return null;

  const embed = hasCoords ? googleMapsCoordEmbedUrl(latitude, longitude) : googleMapsEmbedUrl(place);
  const open = hasCoords ? googleMapsCoordUrl(latitude, longitude) : googleMapsSearchUrl(place);

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <iframe title={title} src={embed} className="h-48 w-full bg-muted" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      <a className="block px-3 py-2 text-sm text-foreground" href={open} target="_blank" rel="noreferrer">
        Open exact location in Google Maps
      </a>
    </div>
  );
}
