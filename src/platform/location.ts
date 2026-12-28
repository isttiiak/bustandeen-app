import * as Location from 'expo-location';
import { Platform } from 'react-native';

// One location fix for "Use my location" (D31). Foreground ("when in use") permission only, asked here and
// by the compass's "Enable compass" below (D34); approximate accuracy, as a city-level fix is enough for prayer times. No watching, no
// background task. The coordinates are returned to the caller and never logged (rule 6).

export type FixResult =
  { kind: 'ok'; latitude: number; longitude: number } | { kind: 'denied' } | { kind: 'failed' };

const TIMEOUT_MS = 10_000; // the website's geolocation timeout

export async function getOneFix(): Promise<FixResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== Location.PermissionStatus.GRANTED) return { kind: 'denied' };
    // With approximate location only (D31) the place comes from the phone's network location. When that is off, Android asks
    // to turn it on. The answer is waited for here, before the time limit starts: reading the question took the ten seconds,
    // and a slow yes failed. After a no the search still runs, if location itself is on.
    await Location.enableNetworkProviderAsync().catch(() => undefined);
    if (!(await Location.hasServicesEnabledAsync())) return await lastKnown();
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Low,
        // Asked above: a second no here would fail at once.
        mayShowUserSettingsDialog: false,
      }),
      new Promise<null>((res) => setTimeout(() => res(null), TIMEOUT_MS)),
    ]);
    return fix ? okOf(fix) : await lastKnown();
  } catch {
    // Location left off, no provider, or the module missing.
    return lastKnown();
  }
}

/** Within the hour a phone has hardly left its town, which is all prayer times need. */
const LAST_KNOWN_MS = 60 * 60_000;

/** Indoors a new fix may not come in time although the phone knew its place a moment ago. */
async function lastKnown(): Promise<FixResult> {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MS });
    return last ? okOf(last) : { kind: 'failed' };
  } catch {
    // The city search still works.
    return { kind: 'failed' };
  }
}

function okOf(fix: Location.LocationObject): FixResult {
  const { latitude, longitude } = fix.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { kind: 'failed' };
  return { kind: 'ok', latitude, longitude };
}

// The compass for the Qibla screen (D34): the OS heading, on the same foreground permission as above. Watched only
// while the Qibla screen is in front; the caller removes the watch. On Android the library reads the last known
// fix (or one new fix) on the phone for the magnetic declination; nothing is sent anywhere, nothing is logged.

export type CompassPermission = 'granted' | 'ask' | 'blocked';

/** Android 12 (API 31). Below it, expo-location's heading reads the GPS provider, which needs fine location (blocked
 *  by D31), and crashes the app when it resumes (P3-04 section 9, seen on Android 10). */
export const COMPASS_MIN_ANDROID_API = 31;

/** Whether the live compass may run on this phone. False: show the angle only and never start the heading watch. */
export function compassSupported(
  os: string = Platform.OS,
  version: string | number = Platform.Version
): boolean {
  if (os !== 'android') return true;
  return Number(version) >= COMPASS_MIN_ANDROID_API;
}

const permissionOf = (perm: Location.LocationPermissionResponse): CompassPermission =>
  perm.status === Location.PermissionStatus.GRANTED
    ? 'granted'
    : perm.canAskAgain
      ? 'ask'
      : 'blocked';

/** Reads the permission without asking. */
export async function compassPermission(): Promise<CompassPermission> {
  return permissionOf(await Location.getForegroundPermissionsAsync());
}

/** Asks for the permission (only from the person's tap on "Enable compass"). */
export async function askCompassPermission(): Promise<CompassPermission> {
  return permissionOf(await Location.requestForegroundPermissionsAsync());
}

export interface CompassReading {
  trueHeading: number;
  magHeading: number;
  accuracy: number;
}

export function watchCompass(
  onReading: (r: CompassReading) => void
): Promise<{ remove: () => void }> {
  return Location.watchHeadingAsync(onReading);
}
