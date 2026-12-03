import * as Location from 'expo-location';

// One location fix for "Use my location" (D31). Foreground ("when in use") permission only, asked here and
// nowhere else; approximate accuracy, as a city-level fix is enough for prayer times. No watching, no
// background task. The coordinates are returned to the caller and never logged (rule 6).

export type FixResult =
  { kind: 'ok'; latitude: number; longitude: number } | { kind: 'denied' } | { kind: 'failed' };

const TIMEOUT_MS = 10_000; // the website's geolocation timeout

export async function getOneFix(): Promise<FixResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== Location.PermissionStatus.GRANTED) return { kind: 'denied' };
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      new Promise<null>((res) => setTimeout(() => res(null), TIMEOUT_MS)),
    ]);
    if (!fix) return { kind: 'failed' };
    const { latitude, longitude } = fix.coords;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { kind: 'failed' };
    return { kind: 'ok', latitude, longitude };
  } catch {
    // Location services off, no provider, or the module missing: the city search still works.
    return { kind: 'failed' };
  }
}
