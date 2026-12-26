import {
  autoHijriCountry,
  clampOffset,
  loadZoneLookup,
  resolveHijriDay,
  type HijriDaySource,
} from '@bustandeen/core';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { usePlaceVersion } from '@/features/place/store';
import { addDays, islamicDay } from '@/lib/days';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { appOutbox, queueAccount, useAppOutbox } from '@/sync/appOutbox';

import { fetchMoonSighting } from './api/moonSighting';
import {
  applyHijriChoice,
  applyServerHijri,
  readHijriChoice,
  readHijriInputs,
  writeHijriInput,
} from './logic/inputs';
import { autoOffer, type AutoOffer } from './logic/autoOffer';
import { isAnnounced, mayBeEid, openDay, type OpenDay } from './logic/openDay';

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

/** The outbox domain of the choice: one `PATCH /user/me` with `hijriOffset`, the latest replacing any unsent. */
export const HIJRI_DOMAIN = 'profile.hijri';

/**
 * The server's copy at sign-in (called after `/auth/verify`). While a choice made on this phone is still on its
 * way, the phone's copy is the newer one and stays (the website sends at once, so it has no such gap).
 */
export async function syncHijriFromServer(uid: string, user: unknown): Promise<void> {
  try {
    const outbox = await appOutbox();
    if (outbox.unsent(uid, HIJRI_DOMAIN) > 0) return;
  } catch {
    // No database: nothing can be waiting in it.
  }
  if (applyServerHijri(prefStore, user)) bump();
}

/**
 * The person's choice (web `HijriDateSetting`): their own -2 to +2, or null for Automatic. Applies on this
 * phone at once; signed in, it goes to the profile through the outbox (`hijriOffset`, null = Automatic).
 */
export function chooseHijri(days: number | null): void {
  if (applyHijriChoice(prefStore, days)) bump();
  // Kept for the profile even before the sign-in is confirmed (an offline start), or the server's older copy would
  // undo it.
  const uid = queueAccount();
  if (!uid) return;
  void appOutbox()
    .then((outbox) => {
      outbox.replace({
        ownerUid: uid,
        domain: HIJRI_DOMAIN,
        method: 'PATCH',
        path: '/user/me',
        body: { hijriOffset: days === null ? null : clampOffset(days) },
      });
      return outbox.flush();
    })
    .catch((e: unknown) =>
      console.error('Hijri choice not queued', e instanceof Error ? e.name : 'unknown')
    );
}

/** The current choice, redrawn when it changes: the person's offset, or null for Automatic. Read as the store's
 *  snapshot, so the React Compiler cannot keep an old read (a plain read here has no input it can see change). */
export function useHijriChoice(): number | null {
  return useSyncExternalStore(subscribe, () => readHijriChoice(prefStore));
}

/** What Automatic gives on the Islamic day, whichever option is chosen now: the stored country and core's answer
 *  with no offset of the person's own (web `HijriAutoOption`). */
export function useHijriAutomatic(now: Date): {
  country: string | null;
  auto: HijriDaySource;
  /** The announced month has not begun yet. */
  ahead: boolean;
} {
  const day = islamicDay(now);
  const r = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      const auto = resolveHijriDay({ ...inputs, manual: false, userOffset: 0, day });
      return { country: inputs.country, auto, ahead: !!auto.record && auto.record.startDate > day };
    },
    // `r` is the inputs' version: they are read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [day, r]
  );
}

/** Whether to offer Automatic again to a person on their own setting (`autoOffer`), and whether Home shows it now. */
export function useAutoOffer(now: Date): (AutoOffer & { onHome: boolean }) | null {
  const day = islamicDay(now);
  const r = useHijriRev();
  return useMemo(
    () => {
      const offer = autoOffer(readHijriInputs(prefStore), day);
      if (!offer) return null;
      const closed = prefStore.getString(PREF_KEYS.hijriOfferClosed);
      return { ...offer, onHome: offer.homeMonth !== null && offer.homeMonth !== closed };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [day, r]
  );
}

/** The cross on Home's offer: not shown again for that month. */
export function closeAutoOffer(month: string): void {
  if (writeHijriInput(prefStore, PREF_KEYS.hijriOfferClosed, month)) bump();
}

/** As the website's query: a committee announces in the evening, so look again when the app returns, at most
 *  once an hour. */
export const RECORDS_STALE_MS = 60 * 60_000;
/** While the end of Ramadan is not known, each return to the app may look again after this. */
export const OPEN_STALE_MS = 5 * 60_000;
let lastFetch = 0;
let inFlight: Promise<void> | null = null;

export function refreshMoonSighting(now = Date.now()): Promise<void> {
  if (inFlight) return inFlight;
  const open = openDay(readHijriInputs(prefStore), islamicDay(new Date(now))) !== null;
  if (lastFetch && now - lastFetch < (open ? OPEN_STALE_MS : RECORDS_STALE_MS))
    return Promise.resolve();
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

/** Mounted once at the root: the outbox; records on start and on return to the app; the country when the place changes
 *  and once the zone map has loaded. */
export function useHijriSync(): void {
  // The app's outbox runs from here: route files import only from features, and this is the first feature
  // with a write in release builds (zikr sync is development only, D27).
  useAppOutbox();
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
export function useHijriToday(now: Date): HijriDaySource & { open: OpenDay | null } {
  const day = islamicDay(now);
  const r = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      return { ...resolveHijriDay({ ...inputs, day }), open: openDay(inputs, day) };
    },
    // `r` is the inputs' version: the inputs are read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [day, r]
  );
}

/** What the moon still leaves open, for a calendar's days from `today` on. A day gone by is shown as it was, but
 *  while today may be Eid, yesterday is not called Eid either. */
export function useMoonOpen(today: string) {
  const r = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      const from = openDay(inputs, today) === 'maybeEid' ? addDays(today, -1) : today;
      return {
        openOf: (day: string): OpenDay | null => (day < from ? null : openDay(inputs, day)),
        /** Whether no sunnah fast is named on this day (`mayBeEid`). */
        noFast: (day: string): boolean => mayBeEid(inputs, day),
        /** Whether an Eid on this day is only expected. */
        expected: (day: string): boolean => day >= from && !isAnnounced(inputs, day),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [today, r]
  );
}
export type MoonOpen = ReturnType<typeof useMoonOpen>;

/** For tests: forget the last fetch time. */
export function resetHijriSyncForTests(): void {
  lastFetch = 0;
  inFlight = null;
}
