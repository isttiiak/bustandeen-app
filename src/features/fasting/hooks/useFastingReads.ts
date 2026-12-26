import { announcedHaramDays, fastDate, resolveHijriDay } from '@bustandeen/core';
import { useMemo } from 'react';

import { isOwnRecord } from '@/features/hijri/logic/answers';
import { readHijriInputs } from '@/features/hijri/logic/inputs';
import { useHijriRev } from '@/features/hijri/store';
import { addDays } from '@/lib/days';
import { prefStore } from '@/lib/prefs';
import { useOwnedQuery } from '@/lib/query';

import {
  fetchFastingHistory,
  fetchFastingLog,
  fetchFastingSummary,
  fetchTarawihNights,
} from '../api/fasting';
import { FASTING_DOMAIN } from '../logic/writes';
import type { FastingLog, FastingSummary } from '../types';

// The fasting reads (web `useFastingLog`, `useFastingSummary`, `useFastingHistory`, `useTarawihNights`), as fresh as
// on the website. Each "today" is the fast date (core `fastDate`), never the counter day (CLAUDE.md rule 5). A guest
// makes no request.

/** One fast date's log; null when there is none. */
export function useFastingLog(date: string) {
  return useOwnedQuery<FastingLog | null>({
    domain: FASTING_DOMAIN,
    key: ['log', date],
    fetch: (uid) => fetchFastingLog(uid, date),
    staleTime: 60_000,
  });
}

/** The Eid and Tashrīq days the person's country has announced, for the summary: the latest 100 (20 years), as the
 *  website sends them. Not those the person's own answer fixes: an answer stays on the phone. */
function useAnnouncedHaram(): string {
  const rev = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      return announcedHaramDays(inputs)
        .filter((day) => !isOwnRecord(resolveHijriDay({ ...inputs, day }).record))
        .slice(-100)
        .join(',');
    },
    // `rev` is the Hijri inputs' version: they are read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [rev]
  );
}

/** Profile, progress and recent logs, counted to today's fast date. A fast logged on a day that was then announced as
 *  Eid is left out of the counts (owner, 2026-12-24); the log stays until the person removes it. */
export function useFastingSummary(now: Date = new Date()) {
  const today = fastDate(now);
  const haram = useAnnouncedHaram();
  return useOwnedQuery<FastingSummary>({
    domain: FASTING_DOMAIN,
    key: ['summary', today, ...(haram ? [haram] : [])],
    fetch: (uid) => fetchFastingSummary(uid, today, haram),
    staleTime: 2 * 60_000,
  });
}

/** The span a history read covers (backend `getHistory`): `days` fast dates ending today, and tomorrow, so a fast
 *  intended for tomorrow shows too. */
export function historySpan(days: number, today: string): { from: string; to: string } {
  return { from: addDays(today, -(Math.min(400, Math.max(1, days)) - 1)), to: addDays(today, 1) };
}

/** The logs of the last `days` fast dates (at most 400), oldest first. */
export function useFastingHistory(days = 365, enabled = true, now: Date = new Date()) {
  const today = fastDate(now);
  return useOwnedQuery<FastingLog[]>({
    domain: FASTING_DOMAIN,
    key: ['history', days, today],
    fetch: (uid) => fetchFastingHistory(uid, days, today),
    enabled,
    staleTime: 60_000,
  });
}

/** The nights tarawih was prayed, newest first, each named after the fast that follows it. */
export function useTarawihNights(enabled = true) {
  return useOwnedQuery<string[]>({
    domain: FASTING_DOMAIN,
    key: ['tarawih'],
    fetch: (uid) => fetchTarawihNights(uid),
    enabled,
    staleTime: 60_000,
  });
}
