import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { uiPrefs } from '@/lib/uiPrefs';

// Haptic vocabulary (docs/06-UI-DESIGN.md section 7). One place, so the vibration preference can
// switch every call off: the web pref `bustandeen_vibration` (`'0'` = off), changed in Settings and
// applied at once (src/lib/uiPrefs.ts). Failures are swallowed: a missing motor must never break a tap.

export type HapticKind =
  /** One more item goes by while a row is scrolled: the faintest. */
  | 'scroll'
  /** A light tick: a zikr count, a button press. */
  | 'tick'
  /** A selection changed: option, segment, toggle. */
  | 'select'
  /** A target was reached. */
  | 'medium'
  /** A whole set was completed, e.g. all five prayers. */
  | 'success'
  | 'warning';

/** Tests and Settings: turns every haptic on or off (saved under the web key). */
export function setHapticsEnabled(value: boolean): void {
  uiPrefs.setVibration(value);
}
export function hapticsEnabled(): boolean {
  return uiPrefs.get().vibration;
}

// Android: the phone maker's own tuned effects, the same as the keyboard and the system buttons. The library's other
// calls run the motor at 12 to 20 percent for 50 ms, which one phone does not feel and another buzzes at.
const androidEffect = (kind: HapticKind): Haptics.AndroidHaptics => {
  const A = Haptics.AndroidHaptics;
  switch (kind) {
    case 'scroll':
      return A.Clock_Tick;
    case 'tick':
    case 'select':
      return A.Virtual_Key;
    case 'medium':
      return A.Long_Press;
    case 'success':
      return A.Confirm;
    case 'warning':
      return A.Reject;
  }
};

/** Confirm and Reject came with Android 11; an older phone gives the firm press instead. */
const onAndroid = (kind: HapticKind): Promise<void> =>
  Haptics.performAndroidHapticsAsync(androidEffect(kind)).catch(() =>
    Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press)
  );

export function haptic(kind: HapticKind): void {
  if (!hapticsEnabled()) return;
  const run = (): Promise<void> => {
    if (Platform.OS === 'android') return onAndroid(kind);
    switch (kind) {
      case 'tick':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      case 'scroll':
      case 'select':
        return Haptics.selectionAsync();
      case 'medium':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      case 'success':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      case 'warning':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };
  run().catch(() => undefined);
}

/** A short run of the same haptic (a milestone pattern). Fire and forget: the taps are timed, never awaited, so a
 *  count is never held up by the motor. */
export function hapticPulses(kind: HapticKind, count: number, gapMs = 90): void {
  if (!hapticsEnabled()) return;
  haptic(kind);
  for (let i = 1; i < count; i++) setTimeout(() => haptic(kind), i * gapMs);
}
