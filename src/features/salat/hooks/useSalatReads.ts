import { useOwnedQuery } from '@/lib/query';

import { fetchSalatAnalytics, fetchSalatDebt, fetchSalatLog, fetchTahajjud } from '../api/salat';
import { salatToday, salatWindow } from '../logic/salatDay';
import { emptySalatLog } from '../logic/status';
import type { TahajjudState } from '../logic/writes';
import type { SalatAnalytics, SalatDebt, SalatLog } from '../types';

// The salat reads of the tracker (web `useSalatLog`, `useSalatDebt`): a minute fresh, as on the website.
// A guest makes no request and sees an empty day.

export const SALAT = 'salat';
const FRESH_MS = 60_000;

/** One prayer date's log. `date` is always a prayer date (CLAUDE.md rule 5); there is no civil fallback. */
export function useSalatLog(date: string) {
  return useOwnedQuery<SalatLog>({
    domain: SALAT,
    key: ['log', date],
    fetch: (uid) => fetchSalatLog(uid, date),
    staleTime: FRESH_MS,
    placeholderData: emptySalatLog(date),
  });
}

export function useSalatDebt() {
  return useOwnedQuery<SalatDebt>({
    domain: SALAT,
    key: ['debt'],
    fetch: (uid) => fetchSalatDebt(uid),
    staleTime: FRESH_MS,
  });
}

/** One night's Tahajjud (web `useTahajjud`). `night` comes from `tahajjudNight`, never a prayer date. */
export function useTahajjud(night: string) {
  return useOwnedQuery<TahajjudState>({
    domain: SALAT,
    key: ['tahajjud', night],
    fetch: (uid) => fetchTahajjud(uid, night),
    staleTime: FRESH_MS,
  });
}

/** Salat statistics over `days` ending on `until` or today (web `useSalatAnalytics(days, today, until)`): five
 *  minutes fresh, keyed by the window, so a new prayer date or open day reads again. */
export function useSalatAnalytics(days: number, now: Date = new Date(), until?: string) {
  const span = salatWindow(salatToday(now), until, now);
  return useOwnedQuery<SalatAnalytics>({
    domain: SALAT,
    key: ['analytics', days, ...span.key],
    fetch: (uid) => fetchSalatAnalytics(uid, days, undefined, until),
    staleTime: 5 * 60_000,
  });
}
