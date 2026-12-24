import { useAccountGender } from '@/features/auth/profile';
import { prayerDateTimes, salatToday } from '@/features/salat/logic/salatDay';
import { PRAYER_IDS, type PrayerId } from '@/features/salat/types';
import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';
import { useOwnedQuery } from '@/lib/query';

import { fastDate } from '@bustandeen/core';
import { useMemo, useSyncExternalStore } from 'react';

import { fetchRayhanahExcuse } from '../api/excused';
import { shownCount } from '../logic/discreet';
import { isFastExcused } from '../logic/fastExcuse';

// Read only for a sister, as on the website. Domain `cycle` is kept in memory only, never written to the phone
// by the query cache (`MEMORY_ONLY_DOMAINS`).

export interface DayExcuse {
  /** The running episode excuses all five prayers: nothing to log. A finished one has them in `prayers`. */
  wholeDay: boolean;
  /** The day is in the running episode, from its first day on (its fast is excused, also when some prayers are not). */
  running: boolean;
  /** The prayers excused that day: all five, or some on a day her days started or ended. */
  prayers: readonly PrayerId[];
}

const NONE: DayExcuse = { wholeDay: false, running: false, prayers: [] };

/** Her summary, for a sister only, under the prayer date the website asks with. */
function useExcuseRead() {
  const female = useAccountGender() === 'female';
  const today = salatToday();
  const { data } = useOwnedQuery({
    domain: 'cycle',
    key: ['excuse', today],
    fetch: (uid) => fetchRayhanahExcuse(uid, today),
    enabled: female,
    staleTime: 60_000,
  });
  return { female, data };
}

export function useRayhanahExcuse(date: string): DayExcuse {
  const { female, data } = useExcuseRead();
  if (!female || !data) return NONE;
  const running = data.activeStart !== null && date >= data.activeStart;
  // On the day it started the server may excuse only the prayers from then on; the ones before stay hers to log.
  const listed = (data.excusedDays ?? data.partialDays).find((d) => d.date === date);
  const whole = data.excusedDays || listed ? listed?.excused.length === 5 : running;
  return {
    running,
    wholeDay: running && whole,
    prayers: whole ? PRAYER_IDS : (listed?.excused ?? []),
  };
}

/** Her wholly excused days, finished episodes too, for the week strip, the calendars and the kaza list. `known` is
 *  false for a sister until they have arrived: no day is called missed before that (web `useExcusedDates`). */
export function useExcusedDates(): { whole: ReadonlySet<string>; known: boolean } {
  const { female, data } = useExcuseRead();
  const days = female ? data?.excusedDays : null;
  const whole = useMemo(
    () => new Set((days ?? []).filter((d) => d.excused.length === 5).map((d) => d.date)),
    [days]
  );
  return { whole, known: !female || data !== undefined };
}

/** A day's count of settled prayers as it may be shown to others (web `useShownDone`). */
export function useShownDone(now: Date): (date: string, completed: number) => number {
  const { whole } = useExcusedDates();
  const today = salatToday(now);
  const { prayers } = useRayhanahExcuse(today);
  const times = prayerDateTimes(now);
  // With no saved place nothing is known to be waiting, as on the website.
  const began = (id: PrayerId) => !times || times[id] <= now;
  const her = {
    whole,
    today,
    begun: PRAYER_IDS.filter(began).length,
    waiting: prayers.filter((id) => !began(id)).length,
  };
  return (date, completed) => shownCount(date, completed, her);
}

/** Whether her days excuse a fast date (P7-04), for the Ramadan and Fasting screens. Always false for a brother. */
export function useFastExcused(now: Date = new Date()): (day: string) => boolean {
  const { female, data } = useExcuseRead();
  const today = fastDate(now);
  return (day) => female && isFastExcused(data, day, today);
}

/** Whether her days are known. Nothing is written for her on its own (an intention counted at Maghrib) before that. */
export function useExcuseKnown(): boolean {
  const { female, data } = useExcuseRead();
  return !female || data !== undefined;
}

/** Discreet mode (web `useDiscreet`): nothing on the screen may say or hint at her days. On until it is known. */
export function useDiscreet(): boolean {
  const { female, data } = useExcuseRead();
  // Switched on since her days were read: at once.
  const on = useSyncExternalStore(
    subscribePrefs,
    () => prefStore.getString(PREF_KEYS.discreetMode) === '1'
  );
  return female && (on || (data?.discreet ?? true));
}
