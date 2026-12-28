import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  deviceZone,
  loadZoneLookup,
  migratePrayerDefaultsOnce,
  readSavedPlace,
} from '@bustandeen/core';

import '@/platform/coreEnv';
import { asApp, PREF_KEYS, prefStore } from '@/lib/prefs';

import { parseStoredPlace, type StoredPlace } from './logic/places';

// The saved prayer place: `bustandeen_location` with the website's exact JSON (`{ latitude, longitude, name }`),
// which core's readSavedPlace reads. On the phone only: not a synced key on the website either, never sent to
// the server, never logged (rule 6). The coordinates are kept as the fix gave them, as on the website.

export type PlaceLookup = 'device' | 'osm';

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
// Bumped when the zone map has loaded or the phone's own zone has changed, so screens read the place's zone again.
let version = 0;
let cached: { raw: string | undefined; place: StoredPlace | null } = {
  raw: undefined,
  place: null,
};

function read(): StoredPlace | null {
  const raw = prefStore.getString(PREF_KEYS.location);
  if (raw !== cached.raw) cached = { raw, place: parseStoredPlace(raw) };
  return cached.place;
}

let zoneMapReady = false;
function zoneMapThenEmit(): void {
  void loadZoneLookup().then(() => {
    zoneMapReady = true;
    version += 1;
    emit();
  });
}

export function savePlace(place: StoredPlace): void {
  prefStore.setString(
    PREF_KEYS.location,
    JSON.stringify({ latitude: place.latitude, longitude: place.longitude, name: place.name })
  );
  emit();
  // With the map already here every time is right at once: a second round would only do the same work again.
  if (!zoneMapReady) zoneMapThenEmit();
}

export function clearPlace(): void {
  prefStore.remove(PREF_KEYS.location);
  emit();
}

export const getSavedPlace = read;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The saved place, or null. Re-renders on save, clear, and once the zone map is ready. */
export function useSavedPlace(): StoredPlace | null {
  return useSyncExternalStore(subscribe, read);
}

/** Changes when the place or its zone may have changed: a dependency for memoised times. */
export function usePlaceVersion(): string {
  return useSyncExternalStore(subscribe, () => {
    read();
    return `${version}:${cached.raw ?? ''}`;
  });
}

/** Where place names come from (web key `bustandeen_place_lookup`; this phone's own choice, D45). */
export function getPlaceLookup(): PlaceLookup {
  return prefStore.getString(PREF_KEYS.placeLookup) === 'osm' ? 'osm' : 'device';
}

export function setPlaceLookup(mode: PlaceLookup): void {
  prefStore.setString(PREF_KEYS.placeLookup, mode);
}

const phoneZone = () => `${deviceZone()} ${new Date().getTimezoneOffset()}`;

/** Within 500 m of Bangladesh's border the phone's zone decides the clock (core 0.17.0), and it can change while a page
 *  is open or reminders wait: looked at on return to the app and once a minute. */
function watchPhoneZone(): void {
  let known = phoneZone();
  const look = () => {
    const zone = phoneZone();
    if (zone === known) return;
    known = zone;
    version += 1;
    emit();
  };
  AppState.addEventListener('change', (state) => {
    if (state === 'active') look();
  });
  setInterval(look, 60_000);
}

let started = false;
/**
 * App start, as the website's main.tsx: keep the prayer defaults of someone who already had a place
 * (`migratePrayerDefaultsOnce`, TIME-03 P1-05), then load the zone map when a place is saved. From then on the
 * phone's own zone is watched.
 */
export function startPrayerPlace(): void {
  if (started) return;
  started = true;
  try {
    asApp(migratePrayerDefaultsOnce);
  } catch {
    // A storage problem must not stop the app from starting; core falls back to the country defaults.
  }
  if (readSavedPlace()) zoneMapThenEmit();
  watchPhoneZone();
}
