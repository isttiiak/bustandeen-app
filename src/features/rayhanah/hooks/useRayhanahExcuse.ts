import { useAccountGender, useProfileKnown } from '@/features/auth/profile';
import { prayerDateTimes, salatToday } from '@/features/salat/logic/salatDay';
import { PRAYER_IDS, type PrayerId } from '@/features/salat/types';
import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';
import { addDays } from '@/lib/days';
import { ownedKey, useCacheOwner, useOwnedQuery } from '@/lib/query';

import { fastDate } from '@bustandeen/core';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { fetchRayhanahExcuse, type RayhanahExcuse } from '../api/excused';
import { shownCount } from '../logic/discreet';
import { isFastExcused, restsFromFast, runningExcuses } from '../logic/fastExcuse';

// Read only for a sister, as on the website. Domain `cycle` is kept in memory only, never written to the phone
// by the query cache (`MEMORY_ONLY_DOMAINS`).

export interface DayExcuse {
  /** The running episode excuses all five prayers: nothing to log. A finished one has them in `prayers`. */
  wholeDay: boolean;
  /** The day is in the running episode, from its first day to the last one she counts as excused. */
  running: boolean;
  /** The running episode takes this day's fast. Not on a day it began after Maghrib: that fast had ended. */
  fast: boolean;
  /** The prayers excused that day: all five, or some on a day her days started or ended. */
  prayers: readonly PrayerId[];
}

const NONE: DayExcuse = { wholeDay: false, running: false, fast: false, prayers: [] };

/** Her summary, for a sister only, under the prayer date the website asks with. */
function useExcuseRead() {
  const female = useAccountGender() === 'female';
  const today = salatToday();
  const { data, dataUpdatedAt, isFetching, refetch } = useOwnedQuery({
    domain: 'cycle',
    key: ['excuse', today],
    fetch: (uid) => fetchRayhanahExcuse(uid, today),
    enabled: female,
    staleTime: 60_000,
  });
  // Just after Fajr, offline: the answer read on the day before still holds for the days before today. Never for today,
  // and the fasting reads do not use it.
  const owner = useCacheOwner();
  const client = useQueryClient();
  const past =
    data ??
    (female && owner
      ? client.getQueryData<typeof data>(ownedKey(owner, 'cycle', 'excuse', addDays(today, -1)))
      : undefined);
  return { female, today, data, dataUpdatedAt, past, isFetching, refetch };
}

export function useRayhanahExcuse(date: string): DayExcuse {
  const { female, today, data: fresh, past } = useExcuseRead();
  const data = date < today ? past : fresh;
  if (!female || !data) return NONE;
  const running = runningExcuses(data, date);
  // On the day it started the server may excuse only the prayers from then on; the ones before stay hers to log.
  const listed = (data.excusedDays ?? data.partialDays).find((d) => d.date === date);
  const whole = data.excusedDays || listed ? listed?.excused.length === 5 : running;
  return {
    running,
    fast: restsFromFast(data, date),
    wholeDay: running && whole,
    prayers: whole ? PRAYER_IDS : (listed?.excused ?? []),
  };
}

/** Her wholly excused days, finished episodes too, for the week strip, the calendars and the kaza list. `known` is
 *  false for a sister until they have arrived: no day is called missed before that (web `useExcusedDates`). */
export function useExcusedDates(): { whole: ReadonlySet<string>; known: boolean } {
  const { female, past } = useExcuseRead();
  const days = female ? past?.excusedDays : null;
  const whole = useMemo(
    () => new Set((days ?? []).filter((d) => d.excused.length === 5).map((d) => d.date)),
    [days]
  );
  return { whole, known: !female || past !== undefined };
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

const NO_EPISODES: NonNullable<RayhanahExcuse['fastEpisodes']> = [];

/** The days her periods took the fast, for the fasts to make up. `known` is false until it is clear whose account this is
 *  and, for a sister, until her days and her discreet setting have arrived: no number is shown before that. */
export function useFastEpisodes(): {
  episodes: NonNullable<RayhanahExcuse['fastEpisodes']>;
  known: boolean;
} {
  const { female, data } = useExcuseRead();
  const profile = useProfileKnown();
  const on = useDiscreetHere();
  return {
    episodes: (female ? data?.fastEpisodes : null) ?? NO_EPISODES,
    // The setting not read: a running period is hidden, and the number without it would pass for the whole one.
    known: profile && (!female || (data !== undefined && (on || data.discreet !== null))),
  };
}

/** Whether the rest cards ask for her last excused day: past the longest days, not chosen yet, never in discreet mode. */
export function useAsksLastDay(): boolean {
  const { female, data } = useExcuseRead();
  const discreet = useDiscreet();
  return female && !discreet && (data?.asksLastDay ?? false);
}

/** Whether her days were read after `since`, and a way to read them again. Nothing is written for her on its own (an
 *  intention counted at Maghrib) before that: an older copy may miss a period she noted elsewhere since. */
export function useExcuseReadSince(since: Date | undefined): { read: boolean; again: () => void } {
  const { female, data, dataUpdatedAt, refetch } = useExcuseRead();
  const profile = useProfileKnown();
  const again = useCallback(() => {
    if (female) void refetch();
  }, [female, refetch]);
  const fresh = data !== undefined && !!since && dataUpdatedAt > since.getTime();
  return { read: profile && (!female || fresh), again };
}

/** The same for a page of a past day that waits for them: whether they are being read now, and a way to read them again. */
export function useExcuseReading(): { known: boolean; reading: boolean; again: () => void } {
  const { female, past, isFetching, refetch } = useExcuseRead();
  return {
    known: !female || past !== undefined,
    reading: isFetching,
    again: () => void refetch(),
  };
}

/** Discreet mode as this phone has it: switched on since her days were read, it holds at once. */
const useDiscreetHere = (): boolean =>
  useSyncExternalStore(subscribePrefs, () => prefStore.getString(PREF_KEYS.discreetMode) === '1');

/** Discreet mode (web `useDiscreet`): nothing on the screen may say or hint at her days. On until it is known. */
export function useDiscreet(): boolean {
  const { female, data } = useExcuseRead();
  const on = useDiscreetHere();
  return female && (on || (data?.discreet ?? true));
}
