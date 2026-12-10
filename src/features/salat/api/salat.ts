import { api } from '@/lib/api';

import { salatDayQuery } from '../logic/salatDay';
import type { PrayerId, SalatDebt, SalatLog } from '../types';

// Salat reads. Each one runs the server's missed-prayer sweep, so each sends the day parameters of the
// moment it is sent (`salatDayQuery`): a later day here would mark prayers missed early (doc 04 section 6).

/** One prayer date's log (`GET /api/salat?date=`). */
export async function fetchSalatLog(
  uid: string,
  date: string,
  now = new Date()
): Promise<SalatLog> {
  const res = await api.request<{ log: SalatLog }>('/salat', {
    query: { date, ...salatDayQuery(now) },
    asUid: uid,
  });
  return res.log;
}

/** The kaza debt, with the dates to confirm and the first day (`GET /api/salat/debt`). */
export async function fetchSalatDebt(uid: string, now = new Date()): Promise<SalatDebt> {
  const res = await api.request<SalatDebt & { ok?: boolean }>('/salat/debt', {
    query: salatDayQuery(now),
    asUid: uid,
  });
  const { ok: _ok, ...debt } = res;
  return debt;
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
