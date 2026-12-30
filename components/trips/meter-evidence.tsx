import { GoogleMap } from "@/components/maps/google-map";
import { formatKm } from "@/lib/format";

export function MeterEvidence({
  photoUrl,
  alt,
  km,
  saved,
  latitude,
  longitude,
  drivenKm,
  showMap = true,
}: {
  photoUrl: string | null;
  alt: string;
  km: number | null;
  saved: boolean;
  latitude: number | null;
  longitude: number | null;
  drivenKm: number | null;
  showMap?: boolean;
}) {
  return (
    <div className="mt-3 space-y-3">
      {photoUrl ? (
        <a href={photoUrl} target="_blank" rel="noreferrer" className="block">
          {/* Signed URLs are private and short-lived, so they are not passed through the image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt={alt} className="max-h-64 w-full rounded-lg object-cover" />
        </a>
      ) : (
        <div className="flex max-h-64 min-h-32 items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">
          Photo saved
        </div>
      )}
      {km != null ? (
        <div>
          <p className="text-2xl font-semibold tracking-tight">{formatKm(km)} KM</p>
          <p className="mt-1 text-sm text-primary">{saved ? "Driver KM is saved." : "Driver KM from this photo."}</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">The KM from this photo is not saved yet.</p>
      )}
      {drivenKm != null ? (
        <p className="text-sm font-medium">Driver ran {formatKm(drivenKm)} KM.</p>
      ) : null}
      {showMap ? (
        latitude != null && longitude != null ? (
          <GoogleMap latitude={latitude} longitude={longitude} title="Meter photo location" />
        ) : (
          <p className="text-sm text-muted-foreground">Location was not saved with this photo.</p>
        )
      ) : null}
    </div>
  );
}
