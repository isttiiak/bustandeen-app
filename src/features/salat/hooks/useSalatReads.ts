import { useOwnedQuery } from '@/lib/query';

import {
  fetchAutoMark,
  fetchBounceBack,
  fetchDebtHistory,
  fetchDebtInsights,
  fetchJourney,
  fetchSalatAnalytics,
  fetchSalatDebt,
  fetchSalatLog,
  fetchStatsResets,
  fetchTahajjud,
} from '../api/salat';
import type {
  BounceBack,
  DebtBucket,
  JourneyPhase,
  KazaInsights,
  StatsResets,
} from '../logic/analyticsCharts';
import { salatOpenDay, salatToday, salatWindow } from '../logic/salatDay';
import { emptySalatLog } from '../logic/status';
import type { TahajjudState } from '../logic/writes';
import type { AutoMark, SalatAnalytics, SalatDebt, SalatLog } from '../types';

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

/** "Auto-mark prayers" (web `useSalatAuto`): whether prayers wait for a check-in, and from which date. */
export function useAutoMark() {
  return useOwnedQuery<AutoMark>({
    domain: SALAT,
    key: ['auto'],
    fetch: (uid) => fetchAutoMark(uid),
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

/** Kaza added and paid back per bucket (web `useSalatDebtHistory(days, until)`): one minute fresh. */
export function useDebtHistory(days: number, now: Date = new Date(), until?: string) {
  const today = salatToday(now);
  return useOwnedQuery<DebtBucket[]>({
    domain: SALAT,
    key: ['debtHistory', days, until ?? today],
    fetch: (uid) => fetchDebtHistory(uid, days, undefined, until),
    staleTime: 60_000,
  });
}

/** Kaza insights from the itemized ledger (web `useSalatDebtInsights`). */
export function useDebtInsights() {
  return useOwnedQuery<KazaInsights>({
    domain: SALAT,
    key: ['debtInsights'],
    fetch: (uid) => fetchDebtInsights(uid),
    staleTime: 60_000,
  });
}

/** How a missed day is followed (web `useSalatBounceBack`): finished days, half an hour fresh. */
export function useBounceBack(now: Date = new Date()) {
  return useOwnedQuery<BounceBack>({
    domain: SALAT,
    key: ['bounceBack', salatOpenDay(now)],
    fetch: (uid) => fetchBounceBack(uid),
    staleTime: 30 * 60_000,
  });
}

/** Tracking phases (web `useSalatJourney(today)`): five minutes fresh. */
export function useJourney(now: Date = new Date()) {
  return useOwnedQuery<JourneyPhase[]>({
    domain: SALAT,
    key: ['journey', salatToday(now)],
    fetch: (uid) => fetchJourney(uid),
    staleTime: 5 * 60_000,
  });
}

/** Fresh starts and Kaza debt resets (web `useStatsResets`): five minutes fresh. */
export function useStatsResets() {
  return useOwnedQuery<StatsResets>({
    domain: SALAT,
    key: ['statsResets'],
    fetch: (uid) => fetchStatsResets(uid),
    staleTime: 5 * 60_000,
  });
}
