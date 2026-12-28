import { fetchPrefs } from '@/features/settings/api/prefs';
import { api } from '@/lib/api';
import { PREF_KEYS } from '@/lib/prefs';
import { appOutbox } from '@/sync/appOutbox';
import { PREFS_DOMAIN, type PrefsMap } from '@/sync/prefsSync';

import type { PrayerId } from '@/features/salat/types';
import { PRAYER_IDS } from '@/features/salat/types';

import type { CycleRecord } from '../types';
import { readRecord } from './record';

// What the other screens need of her days: which prayers and fasts they excuse, as on the website (`useCycleActive`,
// `useExcusedPrayers`). Her own page reads `record` from the same answer. Anything else in the answer is dropped here. The
// newest answer is kept in the encrypted `cycle_cache` (D56) and never logged or sent anywhere (CLAUDE.md rule 7).

interface ExcusedDay {
  date: string;
  excused: PrayerId[];
}

export interface RayhanahExcuse {
  /** The first day of the episode still going on; every prayer from that day is excused. Null when none. */
  activeStart: string | null;
  /** The days an episode started or ended, with the prayers they excuse (the server works them out). */
  partialDays: ExcusedDay[];
  /** Every day that excuses a prayer, finished episodes too. Null from a server that does not send it yet. */
  excusedDays: ExcusedDay[] | null;
  /** Her episodes as day spans only (P7-04: fasts), the running one with no end. Type, marks and notes are
   *  dropped. */
  intervals: { start: string; end: string | null }[];
  /** An episode is going on now. */
  active: boolean;
  /** Her own choice past the longest days: prayers and fasts are open after this day. Null when she made none. */
  lastExcusedDay: string | null;
  /** Past the longest days of her school and she has not chosen yet (web `lastDayWaits`). */
  asksLastDay: boolean;
  /** The days on which her periods took the fast, every period; the running one has no end. Null from a server that
   *  does not send them yet. */
  fastEpisodes: { from: string; to: string | null }[] | null;
  /** Discreet mode, for a shared phone (set on the website): the app must not say or hint at her days. Null when the
   *  setting could not be read: it then counts as on. */
  discreet: boolean | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const readDay = (v: unknown): string | null => (typeof v === 'string' && DAY.test(v) ? v : null);
const isPrayer = (v: unknown): v is PrayerId =>
  typeof v === 'string' && (PRAYER_IDS as readonly string[]).includes(v);

const readDays = (v: unknown): ExcusedDay[] =>
  (Array.isArray(v) ? v : []).flatMap((d: unknown) => {
    const day = (d ?? {}) as { date?: unknown; excused?: unknown };
    if (typeof day.date !== 'string' || !DAY.test(day.date) || !Array.isArray(day.excused))
      return [];
    return [{ date: day.date, excused: day.excused.filter(isPrayer) }];
  });

export function readExcuse(res: unknown): Omit<RayhanahExcuse, 'discreet'> {
  const r = (res ?? {}) as {
    active?: { startDate?: unknown; lastExcusedDay?: unknown; beyondMax?: unknown } | null;
    partialDays?: unknown;
    excusedDays?: unknown;
    logs?: unknown;
    fastEpisodes?: unknown;
  };
  // The logs only stand in for the list an older server does not send: no more of her record is kept than is used.
  const logs = Array.isArray(r.logs) && !Array.isArray(r.fastEpisodes) ? r.logs : [];
  return {
    active: !!r.active,
    intervals: logs.flatMap((l: unknown) => {
      const log = (l ?? {}) as { startDate?: unknown; endDate?: unknown };
      if (typeof log.startDate !== 'string' || !DAY.test(log.startDate)) return [];
      return [{ start: log.startDate, end: readDay(log.endDate) }];
    }),
    activeStart: readDay(r.active?.startDate),
    lastExcusedDay: readDay(r.active?.lastExcusedDay),
    // Null is the server's word for "not chosen"; an older server sends nothing, and nothing is asked.
    asksLastDay: r.active?.beyondMax === true && r.active.lastExcusedDay === null,
    fastEpisodes: Array.isArray(r.fastEpisodes)
      ? r.fastEpisodes.flatMap((e: unknown) => {
          const { from, to } = (e ?? {}) as { from?: unknown; to?: unknown };
          const first = readDay(from);
          return first && (to === null || readDay(to)) ? [{ from: first, to: readDay(to) }] : [];
        })
      : null,
    partialDays: readDays(r.partialDays),
    excusedDays: Array.isArray(r.excusedDays) ? readDays(r.excusedDays) : null,
  };
}

/** From the synced settings, read again with her days. */
async function fetchDiscreet(uid: string): Promise<boolean | null> {
  try {
    // Her own choice that is still to be sent counts before the account's.
    for (const op of (await appOutbox()).unsentOps(uid, PREFS_DOMAIN).reverse()) {
      const mine = (JSON.parse(op.body) as { prefs?: PrefsMap }).prefs?.[PREF_KEYS.discreetMode];
      if (mine) return mine.v === '1';
    }
  } catch {
    // No database: nothing can be waiting in it.
  }
  try {
    return (await fetchPrefs(uid))[PREF_KEYS.discreetMode]?.v === '1';
  } catch {
    return null;
  }
}

/** One read of her days: what the other screens use, and her record for her own page. */
export interface HerDays extends RayhanahExcuse {
  /** The prayer date it was read on. */
  day: string;
  record: CycleRecord;
}

/** `GET /api/cycle/summary?today=` with the prayer date, as the website asks. */
export async function fetchRayhanahExcuse(uid: string, today: string): Promise<HerDays> {
  const [res, discreet] = await Promise.all([
    api.request<unknown>('/cycle/summary', { query: { today }, asUid: uid }),
    fetchDiscreet(uid),
  ]);
  return { ...readExcuse(res), discreet, day: today, record: readRecord(res) };
}
