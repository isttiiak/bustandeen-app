import { getUserTimezoneOffset } from '@bustandeen/core';

import { api } from '@/lib/api';
import { settingsFresh } from '@/sync/settingsFresh';

import type {
  BounceBack,
  DebtBucket,
  JourneyPhase,
  KazaInsights,
  StatsResets,
} from '../logic/analyticsCharts';
import { salatDayQuery, salatOpenDay, salatToday, salatWindow } from '../logic/salatDay';
import { savedTrip, type AutoContext } from '../logic/trip';
import type { TahajjudState } from '../logic/writes';
import type { AutoMark, PrayerId, SalatAnalytics, SalatDebt, SalatLog } from '../types';

// Salat reads. Each one runs the server's missed-prayer sweep, so each sends the day parameters of the
// moment it is sent (`salatDayQuery`): a later day here would mark prayers missed early (doc 04 section 6).

/** For "Auto-mark prayers": the account's settings are read first when they may be old. When that fails the read goes on
 *  with the journey last known, and calls no prayer over. */
async function autoOf(uid: string): Promise<AutoContext> {
  const fresh = await settingsFresh(uid);
  return { trip: savedTrip(uid), fresh };
}

/** One prayer date's log (`GET /api/salat?date=`). */
export async function fetchSalatLog(
  uid: string,
  date: string,
  now = new Date()
): Promise<SalatLog> {
  const res = await api.request<{ log: SalatLog }>('/salat', {
    query: { date, ...salatDayQuery(now, await autoOf(uid)) },
    asUid: uid,
  });
  return res.log;
}

/** The kaza debt, with the dates to confirm and the first day (`GET /api/salat/debt`). */
export async function fetchSalatDebt(uid: string, now = new Date()): Promise<SalatDebt> {
  const res = await api.request<SalatDebt & { ok?: boolean }>('/salat/debt', {
    query: salatDayQuery(now, await autoOf(uid)),
    asUid: uid,
  });
  const { ok: _ok, ...debt } = res;
  return debt;
}

/** "Auto-mark prayers" (`GET /api/salat/auto-mark`, web `useSalatAuto`). Only what the app shows is kept: the
 *  check-in itself is answered on the website. */
export async function fetchAutoMark(uid: string, now = new Date()): Promise<AutoMark> {
  const { autoMark } = await api.request<{ autoMark?: AutoMark }>('/salat/auto-mark', {
    query: salatDayQuery(now, await autoOf(uid)),
    asUid: uid,
  });
  return {
    on: autoMark?.on ?? false,
    due: autoMark?.due ?? null,
    checkInDue: autoMark?.checkInDue ?? false,
    rev: autoMark?.rev ?? 0,
    handled: autoMark?.handled ?? null,
  };
}

/** Sets one prayer's owed count exactly (`PATCH /api/salat/debt/set`), dated the prayer date. Online only: an
 *  absolute count must not land after later changes, so it is never queued. Answers the new debt. */
export async function setSalatDebt(
  uid: string,
  vars: { prayer: PrayerId; count: number; date: string }
): Promise<SalatDebt> {
  const res = await api.request<SalatDebt & { ok?: boolean }>('/salat/debt/set', {
    method: 'PATCH',
    body: vars,
    asUid: uid,
  });
  const { ok: _ok, ...debt } = res;
  return debt;
}

/** "Count kaza debt" on or off (`PUT /api/salat/debt/counting`, WEB-04), sent with the sweep's day like every
 *  salat read. Online only. Answers the debt with the new `counting`. */
export async function setSalatDebtCounting(
  uid: string,
  on: boolean,
  now = new Date()
): Promise<SalatDebt> {
  const res = await api.request<SalatDebt & { ok?: boolean }>('/salat/debt/counting', {
    method: 'PUT',
    query: salatDayQuery(now, await autoOf(uid)),
    body: { on },
    asUid: uid,
  });
  const { ok: _ok, ...debt } = res;
  return debt;
}

/** Sets every count to 0 and starts counting from `today` (`POST /api/salat/debt/reset`). Online only, never
 *  queued: a reset replayed later would wipe what was counted since. Answers the new debt. */
export async function resetSalatDebt(uid: string, today: string): Promise<SalatDebt> {
  const res = await api.request<SalatDebt & { ok?: boolean }>('/salat/debt/reset', {
    method: 'POST',
    body: { today },
    asUid: uid,
  });
  const { ok: _ok, ...debt } = res;
  return debt;
}

/** One night's Tahajjud and the nights around it (`GET /api/salat/tahajjud?night=`). `night` is a night (core
 *  `nightDate`), never a prayer date. No sweep runs here, so no day parameters. */
export async function fetchTahajjud(uid: string, night: string): Promise<TahajjudState> {
  const res = await api.request<TahajjudState & { ok?: boolean }>('/salat/tahajjud', {
    query: { night },
    asUid: uid,
  });
  const { ok: _ok, ...state } = res;
  return state;
}

/** Salat statistics over `days` ending on `until` or today (`GET /api/salat/analytics`, web `useSalatAnalytics`):
 *  the window of the moment it is sent (`salatWindow`), and the offset of the place for the sign-up day. A past
 *  month is named by `until`; `today` stays the real prayer date. */
export async function fetchSalatAnalytics(
  uid: string,
  days: number,
  now = new Date(),
  until?: string
): Promise<SalatAnalytics> {
  const res = await api.request<SalatAnalytics & { ok?: boolean }>('/salat/analytics', {
    query: {
      days: String(days),
      ...salatWindow(salatToday(now), until, now, await autoOf(uid)).query,
      timezoneOffset: String(getUserTimezoneOffset()),
    },
    asUid: uid,
  });
  const { ok: _ok, ...analytics } = res;
  return analytics;
}

/** Kaza added and paid back per bucket over `days` ending on `until` or today (`GET /api/salat/debt/history`,
 *  web `useSalatDebtHistory`). It reads the ledger and runs no sweep, so it sends the prayer date only. */
export async function fetchDebtHistory(
  uid: string,
  days: number,
  now = new Date(),
  until?: string
): Promise<DebtBucket[]> {
  const res = await api.request<{ ok?: boolean; weeks?: DebtBucket[] }>('/salat/debt/history', {
    query: { days: String(days), today: salatToday(now), ...(until ? { until } : {}) },
    asUid: uid,
  });
  return res.weeks ?? [];
}

/** The itemized kaza ledger read as insights (`GET /api/salat/debt/insights`); no date, no sweep. */
export async function fetchDebtInsights(uid: string): Promise<KazaInsights> {
  const res = await api.request<KazaInsights & { ok?: boolean }>('/salat/debt/insights', {
    asUid: uid,
  });
  const { ok: _ok, ...insights } = res;
  return insights;
}

/** How a missed day is followed, over finished days only (`GET /api/salat/bounce-back`, web
 *  `useSalatBounceBack`): `today` is the earliest day still open, so it reads no open day; no sweep. */
export async function fetchBounceBack(uid: string, now = new Date()): Promise<BounceBack> {
  const res = await api.request<BounceBack & { ok?: boolean }>('/salat/bounce-back', {
    query: { today: salatOpenDay(now) },
    asUid: uid,
  });
  const { ok: _ok, ...bounce } = res;
  return bounce;
}

/** Tracking phases cut at each fresh start (`GET /api/salat/journey`, web `useSalatJourney`): the window of
 *  the moment it is sent. */
export async function fetchJourney(uid: string, now = new Date()): Promise<JourneyPhase[]> {
  const res = await api.request<{ ok?: boolean; phases?: JourneyPhase[] }>('/salat/journey', {
    query: {
      ...salatWindow(salatToday(now), undefined, now, await autoOf(uid)).query,
      timezoneOffset: String(getUserTimezoneOffset()),
    },
    asUid: uid,
  });
  return res.phases ?? [];
}

/** Fresh starts per area and Kaza debt resets (`GET /api/stats/resets`, web `useStatsResets`). Read only here:
 *  the fresh start itself is a Settings feature. */
export async function fetchStatsResets(uid: string): Promise<StatsResets> {
  const res = await api.request<{ ok?: boolean; resets?: StatsResets }>('/stats/resets', {
    asUid: uid,
  });
  return res.resets ?? {};
}
