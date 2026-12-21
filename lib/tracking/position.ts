export type DevicePosition = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export function readPosition(required: boolean) {
  return new Promise<DevicePosition | null>((resolve, reject) => {
    if (!navigator.geolocation) {
      if (required) reject(new Error("Location is not available on this device."));
      else resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        }),
      () => {
        if (required) reject(new Error("Allow location access. This record needs the vehicle location."));
        else resolve(null);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  });
}
