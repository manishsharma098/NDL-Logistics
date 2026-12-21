export type DevicePosition = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

function askPosition(options: PositionOptions) {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export async function readPosition(required: boolean) {
  if (!navigator.geolocation) {
    if (required) throw new Error("Location is not available in this browser.");
    return null;
  }

  const attempts: PositionOptions[] = [
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 },
  ];

  let lastError: GeolocationPositionError | null = null;
  for (const options of attempts) {
    try {
      const position = await askPosition(options);
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
      } satisfies DevicePosition;
    } catch (error) {
      lastError = error as GeolocationPositionError;
      if (lastError.code === 1) break;
    }
  }

  if (!required) return null;
  if (lastError?.code === 1) {
    throw new Error("Allow location access in the browser. A laptop can use its network location.");
  }
  throw new Error("Location could not be read. Turn on location services, allow this site, and try again.");
}
