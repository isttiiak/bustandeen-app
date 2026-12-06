import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import {
  askCompassPermission,
  compassPermission,
  compassSupported,
  watchCompass,
  type CompassPermission,
} from '@/platform/location';
import { haptic } from '@/ui/haptics';

import {
  accuracyLevel,
  headingOf,
  nextAligned,
  turnToQibla,
  unwrap,
  type AccuracyLevel,
} from '../logic/heading';

/**
 * The website's sensor states (`QiblaCompass.tsx`), on the phone's own heading API (D34):
 * - `needs-permission`: the heading needs foreground location permission ("Enable compass", as on iOS Safari).
 * - `denied`: refused and the system will not ask again; settings is the way back.
 * - `waiting` / `active`: watching; active from the first reading.
 * - `unavailable`: no reading within 2.5 s (no magnetometer). A later reading still turns it active.
 * - `unsupported`: Android 11 and older (D34): the angle only; the permission is never read or asked and the watch
 *   never starts, because expo-location's heading crashes there with coarse location.
 * The watch runs only while this screen is focused and the app is in front. The heading never leaves the phone and
 * is never logged (doc 05, S1).
 */
export type SensorState =
  | 'checking'
  | 'needs-permission'
  | 'denied'
  | 'waiting'
  | 'active'
  | 'unavailable'
  | 'unsupported';

/** The website's wait before "No compass sensor detected". */
export const NO_READING_MS = 2500;
/** Low accuracy must last this long before the figure-eight prompt (Android starts at 0 for a moment). */
export const LOW_SETTLE_MS = 2000;

export interface Compass {
  state: SensorState;
  /** Unwrapped dial angle (can pass 360, so the dial turns the short way). */
  unwrapped: number;
  /** The heading now, 0-360. */
  heading: number | null;
  accuracy: AccuracyLevel | null;
  /** Low accuracy has lasted LOW_SETTLE_MS: show the figure-eight prompt. */
  calibrate: boolean;
  /** The phone faces the Qibla (within 5 degrees, released beyond 10). */
  aligned: boolean;
  /** Asks for the permission ("Enable compass"), or opens settings when it is refused for good. */
  enable: () => void;
}

type Perm = 'unknown' | CompassPermission | 'error';

interface Live {
  unwrapped: number;
  heading: number;
  accuracy: AccuracyLevel;
  aligned: boolean;
}

/**
 * The compass for a Qibla `bearing` (null: no place yet, no alignment). `recheck` changes when the permission may
 * have been granted elsewhere ("Use my location").
 */
export function useQiblaCompass(bearing: number | null, recheck?: unknown): Compass {
  const [supported] = useState(compassSupported);
  const [perm, setPerm] = useState<Perm>('unknown');
  const [live, setLive] = useState<Live | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [calibrate, setCalibrate] = useState(false);
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const bearingRef = useRef(bearing);

  useEffect(() => {
    bearingRef.current = bearing;
  }, [bearing]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  // Permission: read (never asked) on focus, on return from settings, and when `recheck` changes.
  useEffect(() => {
    if (!supported || !focused || !foreground) return;
    let cancelled = false;
    compassPermission()
      .then((p) => !cancelled && setPerm(p))
      .catch(() => !cancelled && setPerm('error'));
    return () => {
      cancelled = true;
    };
  }, [supported, focused, foreground, recheck]);

  // The watch itself; every state change below comes from the sensor or a timer.
  const watching = supported && focused && foreground && perm === 'granted';
  useEffect(() => {
    if (!watching) return;
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    let got = false;
    let prev: { raw: number; unwrapped: number } | null = null;
    let aligned = false;
    let lowTimer: ReturnType<typeof setTimeout> | null = null;
    const noReading = setTimeout(() => {
      if (!got && !cancelled) setTimedOut(true);
    }, NO_READING_MS);

    watchCompass((r) => {
      if (cancelled) return;
      const h = headingOf(r);
      if (h === null) return;
      got = true;
      prev = unwrap(prev, h);
      const b = bearingRef.current;
      const now = b != null && nextAligned(aligned, turnToQibla(b, h));
      if (now && !aligned) haptic('medium');
      aligned = now;
      const accuracy = accuracyLevel(r.accuracy);
      if (accuracy === 'low') {
        lowTimer ??= setTimeout(() => !cancelled && setCalibrate(true), LOW_SETTLE_MS);
      } else {
        if (lowTimer) clearTimeout(lowTimer);
        lowTimer = null;
        setCalibrate(false);
      }
      setTimedOut(false);
      setLive({ unwrapped: prev.unwrapped, heading: h, accuracy, aligned: now });
    })
      .then((s) => {
        if (cancelled) s.remove();
        else sub = s;
      })
      .catch(() => !cancelled && setTimedOut(true));

    return () => {
      cancelled = true;
      clearTimeout(noReading);
      if (lowTimer) clearTimeout(lowTimer);
      sub?.remove();
      // A fresh start next time: the last reading is stale once the watch stops.
      setLive(null);
      setTimedOut(false);
      setCalibrate(false);
    };
  }, [watching]);

  const enable = useCallback(() => {
    if (perm === 'blocked') {
      void Linking.openSettings();
      return;
    }
    askCompassPermission()
      .then(setPerm)
      .catch(() => setPerm('error'));
  }, [perm]);

  const state: SensorState = !supported
    ? 'unsupported'
    : perm === 'unknown'
      ? 'checking'
      : perm === 'ask'
        ? 'needs-permission'
        : perm === 'blocked'
          ? 'denied'
          : perm === 'error'
            ? 'unavailable'
            : live
              ? 'active'
              : timedOut
                ? 'unavailable'
                : 'waiting';

  return {
    state,
    unwrapped: live?.unwrapped ?? 0,
    heading: live?.heading ?? null,
    accuracy: live?.accuracy ?? null,
    calibrate,
    aligned: !!live?.aligned && bearing != null,
    enable,
  };
}
