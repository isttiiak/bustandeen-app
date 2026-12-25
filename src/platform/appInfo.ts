import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// `expo-constants` leaves the build number out on Android. `expo-application` knows it, and is in the app already as
// part of `expo-notifications` (a test checks that it stays). Read directly, so it is no dependency of our own.
const native = requireOptionalNativeModule<{ nativeBuildVersion?: string | null }>(
  'ExpoApplication'
);

/** The installed build (Android's version code), or 0 when the phone does not say. */
export function buildNumber(): number {
  const n = Number(native?.nativeBuildVersion ?? 0);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

/** `bustandeen-android/1.0.0 (123)`, sent as `X-Client` (doc 03). No personal data. */
export const clientName = (): string =>
  `bustandeen-${Platform.OS}/${Constants.expoConfig?.version ?? '0.0.0'} (${buildNumber()})`;
