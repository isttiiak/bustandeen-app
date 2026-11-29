import Constants from 'expo-constants';
import { Platform } from 'react-native';

const build = (): string => {
  const android = Constants.platform?.android as { versionCode?: number } | undefined;
  const ios = Constants.platform?.ios as { buildNumber?: string | null } | undefined;
  return String(android?.versionCode ?? ios?.buildNumber ?? 0);
};

/** `bustandeen-android/1.0.0 (123)`, sent as `X-Client` (doc 03). No personal data. */
export const clientName = (): string =>
  `bustandeen-${Platform.OS}/${Constants.expoConfig?.version ?? '0.0.0'} (${build()})`;
