import {
  autoHijriCountry,
  clampOffset,
  loadZoneLookup,
  resolveHijriDay,
  type HijriDaySource,
} from '@bustandeen/core';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useAccountCountry } from '@/features/auth/profile';
import { usePlaceVersion } from '@/features/place/store';
import { addDays, calendarDay, islamicDay } from '@/lib/days';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { appOutbox, queueAccount, useAppOutbox } from '@/sync/appOutbox';

import { fetchMoonSighting } from './api/moonSighting';
import {
  answerableOn,
  answersFor,
  comingQuestions,
  differenceOn,
  followAnnouncement,
  keepAnswers,
  isAsked,
  monthKey,
  openStart,
  parseAnswers,
  questionOn,
  withAnswer,
  type Answer,
  type Answerable,
  type Difference,
  type MonthRef,
  type OpenDate,
  type OpenStart,
  type Question,
} from './logic/answers';
import {
  applyHijriChoice,
  applyServerHijri,
  readHijriChoice,
  readHijriInputs,
  readStoredInputs,
  writeHijriInput,
} from './logic/inputs';
import { autoOffer, type AutoOffer } from './logic/autoOffer';
import { twoCountries, withFollow, type Follow, type TwoCountries } from './logic/followCountry';
import { isAnnounced, noFastSuggested, openDay, type OpenDay } from './logic/openDay';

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
 * `stillMe`: whether `uid` is still signed in; asked after the wait, right before the write.
 */
export async function syncHijriFromServer(
  uid: string,
  user: unknown,
  stillMe: () => boolean
): Promise<void> {
  try {
    const outbox = await appOutbox();
    if (outbox.unsent(uid, HIJRI_DOMAIN) > 0) return;
  } catch {
    // No database: nothing can be waiting in it.
  }
  if (stillMe() && applyServerHijri(prefStore, user)) bump();
}

/**
 * The person's choice (web `HijriDateSetting`): their own -2 to +2, or null for Automatic. Applies on this
 * phone at once; signed in, it goes to the profile through the outbox (`hijriOffset`, null = Automatic).
 */
export function chooseHijri(days: number | null): void {
  let changed = applyHijriChoice(prefStore, days);
  // The newest choice wins: it replaces the person's answers.
  changed = writeHijriInput(prefStore, PREF_KEYS.hijriAnswers, null) || changed;
  if (changed) bump();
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
      const inputs = readStoredInputs(prefStore);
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

// ---- The person's own answers, where nobody enters their country's announcements (`logic/answers.ts`) ----

const readAnswers = (): Answer[] => parseAnswers(prefStore.getString(PREF_KEYS.hijriAnswers));
function writeAnswers(answers: Answer[]): void {
  const value = answers.length ? JSON.stringify(answers) : null;
  if (writeHijriInput(prefStore, PREF_KEYS.hijriAnswers, value)) bump();
}
/** Whether the entered announcements were read at least once; before that nobody is asked. */
const recordsRead = () => prefStore.getString(PREF_KEYS.moonSighting) !== undefined;
const startOn = (day: string): OpenStart | null =>
  recordsRead() ? openStart(readStoredInputs(prefStore), readAnswers(), day) : null;

/** Whether the person wants to be asked about every month, not only Ramadan and the two Eids. This phone only. */
const readEveryMonth = () => prefStore.getString(PREF_KEYS.hijriEveryMonth) === '1';
export function chooseEveryMonth(on: boolean): void {
  if (writeHijriInput(prefStore, PREF_KEYS.hijriEveryMonth, on ? '1' : null)) bump();
}
export const useEveryMonth = (): boolean => useSyncExternalStore(subscribe, readEveryMonth);

/** The month put off with "Not known yet", until the app is opened again. */
let later: string | null = null;
function askLater(key: string | null): void {
  if (later === key) return;
  later = key;
  bump();
}
export const putOffQuestion = (m: MonthRef): void => askLater(monthKey(m));
/** The cross: not asked again on Home for that month. The date setting still takes an answer. */
export function closeQuestion(m: MonthRef): void {
  if (writeHijriInput(prefStore, PREF_KEYS.hijriAskClosed, monthKey(m))) bump();
}

/** When a month began where the person is. Kept on this phone only, and in force at once. */
export const answerMonth = (m: MonthRef, start: string): void =>
  writeAnswers(withAnswer(readAnswers(), readStoredInputs(prefStore), m, start));

/** Back to what applied before the answers: Automatic, or the person's own number. */
export function removeAnswers(): void {
  const mine = answersFor(readStoredInputs(prefStore).country, readAnswers());
  writeAnswers(readAnswers().filter((a) => !mine.some((m) => m.country === a.country)));
}

/** What Home will ask at the beginning of each month from now on, for the evening reminder: the question, and the civil
 *  day on whose evening the first of its two dates can begin. Nothing answered, closed, or not asked of this person, nor
 *  while Home would show a difference to choose between instead. */
export function readComingQuestions(now: Date): { evening: string; question: Question }[] {
  if (!recordsRead()) return [];
  const closed = prefStore.getString(PREF_KEYS.hijriAskClosed);
  const stored = readStoredInputs(prefStore);
  const answers = readAnswers();
  return comingQuestions(stored, answers, islamicDay(now), readEveryMonth()).filter(
    ({ evening, question }) =>
      monthKey(question.month) !== closed && !differenceOn(stored, answers, addDays(evening, 1))
  );
}

/** An entered announcement differs from the answer: follow it, or keep the answer and do not ask again. */
export function settleDifference(d: Difference, follow: boolean): void {
  const stored = readStoredInputs(prefStore);
  if (!follow) {
    writeAnswers(keepAnswers(readAnswers(), stored, d));
    return;
  }
  const rest = followAnnouncement(readAnswers(), stored, d.month);
  // Without an answer left, an own number from before would come back and hide the announcement just chosen.
  if (stored.manual && !answersFor(stored.country, rest).length) chooseHijri(null);
  else writeAnswers(rest);
}

/** What Home asks now, or the difference to choose between; null when nothing. */
export function useHijriQuestion(now: Date): {
  question: Question | null;
  difference: Difference | null;
  country: string | null;
} {
  const day = islamicDay(now);
  const today = calendarDay(now);
  const r = useHijriRev();
  return useMemo(
    () => {
      const stored = readStoredInputs(prefStore);
      const answers = readAnswers();
      const difference = differenceOn(stored, answers, day);
      const q =
        !difference && recordsRead()
          ? questionOn(stored, answers, day, today, readEveryMonth())
          : null;
      const key = q && monthKey(q.month);
      const hidden = key === later || key === prefStore.getString(PREF_KEYS.hijriAskClosed);
      return { question: hidden ? null : q, difference, country: stored.country };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [day, today, r]
  );
}

/** "Your answer" in the date setting: null where the app does not ask and holds no answer. */
export function useHijriAnswers(now: Date): {
  country: string;
  /** Whether the person's answers decide the date now. */
  active: boolean;
  months: Answerable[];
} | null {
  const day = islamicDay(now);
  const r = useHijriRev();
  return useMemo(
    () => {
      const stored = readStoredInputs(prefStore);
      const answers = readAnswers();
      const active = answersFor(stored.country, answers).length > 0;
      if (!stored.country || !(active || (recordsRead() && isAsked(stored, answers, day))))
        return null;
      const months = answerableOn(stored, answers, day, readEveryMonth());
      return { country: stored.country, active, months };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [day, r]
  );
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

/** The country for Automatic: core's rule, as on the website. The profile's country, else the saved place's, else the
 *  phone's. App only: the saved place's where the person chose it (`followCountry.ts`). */
export function syncHijriCountry(profileCountry?: string): void {
  const two = twoCountries(prefStore, profileCountry);
  // The map of the zones is still loading: what was worked out before stays, or the date would jump at every start.
  if (two === 'unknown' && prefStore.getString(PREF_KEYS.hijriCountry)) return;
  const code =
    two && two !== 'unknown' && two.follow === 'place'
      ? two.place
      : autoHijriCountry(profileCountry ?? null);
  if (writeHijriInput(prefStore, PREF_KEYS.hijriCountry, code)) bump();
}

/** The profile's country and the saved place's when they differ, with the person's choice; else null. */
export function useTwoCountries(): TwoCountries | null {
  const country = useAccountCountry();
  const placeVersion = usePlaceVersion();
  const r = useHijriRev();
  return useMemo(
    () => {
      const two = twoCountries(prefStore, country);
      return two === 'unknown' ? null : two;
    },
    // The place, its zone and the choice are read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [country, placeVersion, r]
  );
}

/** The person's choice for these two countries. Kept on this phone, and in force at once. */
export function followCountry(two: TwoCountries, follow: Follow): void {
  const kept = writeHijriInput(
    prefStore,
    PREF_KEYS.hijriFollow,
    withFollow(prefStore, two, follow)
  );
  const moved = writeHijriInput(prefStore, PREF_KEYS.hijriCountry, two[follow]);
  if (kept || moved) bump();
}

/** Mounted once at the root: the outbox; records on start and on return to the app; the country when the place or the
 *  profile's country changes and once the zone map has loaded. */
export function useHijriSync(): void {
  // The app's outbox runs from here: route files import only from features, and this is the first feature
  // with a write in release builds (zikr sync is development only, D27).
  useAppOutbox();
  const placeVersion = usePlaceVersion();
  const country = useAccountCountry();
  useEffect(() => {
    let live = true;
    syncHijriCountry(country);
    void loadZoneLookup().then(() => {
      if (live) syncHijriCountry(country);
    });
    return () => {
      live = false;
    };
  }, [placeVersion, country]);

  useEffect(() => {
    void refreshMoonSighting();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshMoonSighting();
      // "Not known yet" is asked again the next time the app is opened.
      if (state === 'background') askLater(null);
    });
    return () => sub.remove();
  }, []);
}

/** Today's Hijri date: the Islamic day (from Maghrib at the saved place, `islamicDay`) under the person's
 *  choice, their country's records, then Umm al-Qura (core `resolveHijriDay`). */
export function useHijriToday(now: Date): HijriDaySource & {
  open: OpenDay | null;
  /** How to write the date: also as one of two while the person has not said when Ramadan began. */
  named: OpenDate | null;
} {
  const day = islamicDay(now);
  const r = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      const open = openDay(inputs, day);
      return { ...resolveHijriDay({ ...inputs, day }), open, named: open ?? startOn(day) };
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
      const second = openDay(inputs, today) === 'maybeEid' || startOn(today) === 'firstRamadan';
      const from = second ? addDays(today, -1) : today;
      const openOf = (day: string): OpenDay | null => (day < from ? null : openDay(inputs, day));
      return {
        openOf,
        /** How to write a day's Hijri date (`useHijriToday`). Of Ramadan's beginning only as far as the evening of
         *  `today`: a later year's first day stays the calendar's plain date. */
        namedOf: (day: string): OpenDate | null =>
          openOf(day) ?? (day < from || day > addDays(today, 1) ? null : startOn(day)),
        /** Whether no sunnah fast is named on this day. */
        noFast: (day: string): boolean => noFastSuggested(inputs, day),
        /** Whether an Eid on this day is only expected. */
        expected: (day: string): boolean => day >= from && !isAnnounced(inputs, day),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [today, r]
  );
}
export type MoonOpen = ReturnType<typeof useMoonOpen>;

/** The person's own choice and answers leave the phone with a deleted account; the date is Automatic again. The phone keeps
 *  one set of answers, whoever gave them. */
export function forgetHijriChoice(): void {
  const keys = [
    PREF_KEYS.hijriOffset,
    PREF_KEYS.hijriManual,
    PREF_KEYS.hijriAnswers,
    PREF_KEYS.hijriFollow,
  ];
  if (keys.filter((k) => writeHijriInput(prefStore, k, null)).length) bump();
}

/** For tests: forget the last fetch time. */
export function resetHijriSyncForTests(): void {
  lastFetch = 0;
  inFlight = null;
  later = null;
}
