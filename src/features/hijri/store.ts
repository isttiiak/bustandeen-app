import {
  autoHijriCountry,
  loadZoneLookup,
  resolveHijriDay,
  type HijriDaySource,
} from '@bustandeen/core';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { usePlaceVersion } from '@/features/place/store';
import { islamicDay } from '@/lib/days';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

import { fetchMoonSighting } from './api/moonSighting';
import { applyServerHijri, readHijriInputs, writeHijriInput } from './logic/inputs';

// Keeps the Hijri date's inputs current and redraws the screens that show it when one changes (the website's
// `MoonSightingSync` and `HIJRI_INPUTS_EVENT`).

let rev = 0;
const listeners = new Set<() => void>();
function bump(): void {
  rev += 1;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
/** Changes when an input of the Hijri date changed. */
export const useHijriRev = (): number => useSyncExternalStore(subscribe, () => rev);

/** The server's copy at sign-in (called after `/auth/verify`). */
export function syncHijriFromServer(user: unknown): void {
  if (applyServerHijri(prefStore, user)) bump();
}

/** As the website's query: a committee announces in the evening, so look again when the app returns, at most
 *  once an hour. */
export const RECORDS_STALE_MS = 60 * 60_000;
let lastFetch = 0;
let inFlight: Promise<void> | null = null;

export function refreshMoonSighting(now = Date.now()): Promise<void> {
  if (inFlight) return inFlight;
  if (lastFetch && now - lastFetch < RECORDS_STALE_MS) return Promise.resolve();
  inFlight = fetchMoonSighting()
    .then((records) => {
      lastFetch = Date.now();
      if (records && writeHijriInput(prefStore, PREF_KEYS.moonSighting, JSON.stringify(records))) {
        bump();
      }
    })
    .catch(() => {
      // Offline or a server error: the cached records still apply, and the next return to the app tries again.
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** The country for Automatic: core's rule. The profile's country is not read yet (the app has no profile), so it
 *  is the saved place's country, else the phone's (task EV-07, a listed difference). */
export function syncHijriCountry(): void {
  if (writeHijriInput(prefStore, PREF_KEYS.hijriCountry, autoHijriCountry(null))) bump();
}

/** Mounted once at the root: records on start and on return to the app; the country when the place changes
 *  and once the zone map has loaded. */
export function useHijriSync(): void {
  const placeVersion = usePlaceVersion();
  useEffect(() => {
    let live = true;
    syncHijriCountry();
    void loadZoneLookup().then(() => {
      if (live) syncHijriCountry();
    });
    return () => {
      live = false;
    };
  }, [placeVersion]);

  useEffect(() => {
    void refreshMoonSighting();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshMoonSighting();
    });
    return () => sub.remove();
  }, []);
}

/** Today's Hijri date: the Islamic day (from Maghrib at the saved place, `islamicDay`) under the person's
 *  choice, their country's records, then Umm al-Qura (core `resolveHijriDay`). */
export function useHijriToday(now: Date): HijriDaySource {
  const day = islamicDay(now);
  const r = useHijriRev();
  return useMemo(
    () => resolveHijriDay({ ...readHijriInputs(prefStore), day }),
    // `r` is the inputs' version: the inputs are read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [day, r]
  );
}

/** For tests: forget the last fetch time. */
export function resetHijriSyncForTests(): void {
  lastFetch = 0;
  inFlight = null;
}
