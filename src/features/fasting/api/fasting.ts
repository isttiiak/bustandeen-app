import { getUserTimezoneOffset } from '@bustandeen/core';

import { api } from '@/lib/api';

import type { FastingLog, FastingSummary, KaffarahProfile } from '../types';

// Fasting reads (web `hooks/useFasting.ts`). Every one sends the phone's `timezoneOffset` (CLAUDE.md rule 5); the
// fasting routes do not read it yet, so it changes nothing today and is there when they do. Writes go through the
// outbox (`logic/writes.ts`).

const tz = () => String(getUserTimezoneOffset());

/** One fast date's log, or null (`GET /api/fasting?date=`). */
export async function fetchFastingLog(uid: string, date: string): Promise<FastingLog | null> {
  const res = await api.request<{ log: FastingLog | null }>('/fasting', {
    query: { date, timezoneOffset: tz() },
    asUid: uid,
  });
  return res.log ?? null;
}

/** Profile, progress and recent logs, counted to `today`, a fast date (`GET /api/fasting/summary?today=&haram=`).
 *  `haram`: announced Eid and Tashrīq days, comma-separated; a fast logged there counts towards nothing. */
export async function fetchFastingSummary(
  uid: string,
  today: string,
  haram = ''
): Promise<FastingSummary> {
  const res = await api.request<FastingSummary & { ok?: boolean }>('/fasting/summary', {
    query: { today, ...(haram ? { haram } : {}), timezoneOffset: tz() },
    asUid: uid,
  });
  const { ok: _ok, ...summary } = res;
  return summary;
}

/** The logs of the `days` (at most 400) ending on `today`, a fast date, oldest first
 *  (`GET /api/fasting/history?days=&today=`). */
export async function fetchFastingHistory(
  uid: string,
  days: number,
  today: string
): Promise<FastingLog[]> {
  const res = await api.request<{ logs: FastingLog[] }>('/fasting/history', {
    query: { days: Math.min(400, Math.max(1, Math.round(days))), today, timezoneOffset: tz() },
    asUid: uid,
  });
  return res.logs ?? [];
}

/** The nights tarawih was prayed, each named after the fast that follows it, newest first
 *  (`GET /api/fasting/tarawih`). */
export async function fetchTarawihNights(uid: string): Promise<string[]> {
  const res = await api.request<{ nights: string[] }>('/fasting/tarawih', {
    query: { timezoneOffset: tz() },
    asUid: uid,
  });
  return res.nights ?? [];
}

/** Sets the owed Ramadan fasts exactly (`PATCH /api/fasting/profile`). Online only, never queued. */
export async function setQadaOwed(uid: string, qadaOwed: number): Promise<void> {
  await api.request('/fasting/profile', { method: 'PATCH', body: { qadaOwed }, asUid: uid });
}

/** Turns the kaffarah count on, with its days, first day and how an oath's days count, or off (same route). Online only,
 *  never queued. */
export async function setKaffarah(uid: string, kaffarah: KaffarahProfile): Promise<void> {
  await api.request('/fasting/profile', { method: 'PATCH', body: { kaffarah }, asUid: uid });
}

/** Adds a vow (`POST /api/fasting/vows`). Online only: a repeat would add it twice. */
export async function addVow(
  uid: string,
  vow: { title: string; targetDays: number }
): Promise<void> {
  await api.request('/fasting/vows', { method: 'POST', body: vow, asUid: uid });
}

/** Removes a vow from the list (`DELETE /api/fasting/vows/:id`). The fasts logged for it stay. */
export async function deleteVow(uid: string, id: string): Promise<void> {
  await api.request(`/fasting/vows/${encodeURIComponent(id)}`, { method: 'DELETE', asUid: uid });
}
