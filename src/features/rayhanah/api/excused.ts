import { api } from '@/lib/api';

import type { PrayerId } from '@/features/salat/types';
import { PRAYER_IDS } from '@/features/salat/types';

// Rayhanah before its own wave (P4-06, owner 2026-12-07): the Salat tab only needs to know which prayers her days
// excuse, as on the website (`useCycleActive`, `useExcusedPrayers`). Only those fields are kept from the answer;
// the rest of her record is dropped here and never stored, logged or sent anywhere (CLAUDE.md rule 7).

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
  /** Discreet mode, for a shared phone (set on the website): the app must not say or hint at her days. */
  discreet: boolean;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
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
    active?: { startDate?: unknown } | null;
    partialDays?: unknown;
    excusedDays?: unknown;
    logs?: unknown;
  };
  const start = r.active?.startDate;
  const logs = Array.isArray(r.logs) ? r.logs : [];
  return {
    active: !!r.active,
    intervals: logs.flatMap((l: unknown) => {
      const log = (l ?? {}) as { startDate?: unknown; endDate?: unknown };
      if (typeof log.startDate !== 'string' || !DAY.test(log.startDate)) return [];
      const end = typeof log.endDate === 'string' && DAY.test(log.endDate) ? log.endDate : null;
      return [{ start: log.startDate, end }];
    }),
    activeStart: typeof start === 'string' && DAY.test(start) ? start : null,
    partialDays: readDays(r.partialDays),
    excusedDays: Array.isArray(r.excusedDays) ? readDays(r.excusedDays) : null,
  };
}

const DISCREET_KEY = 'bustandeen_discreet_mode';

/** The one choice read from the synced preferences until the app syncs them all (P2-14). When it cannot be read, she
 *  may have chosen it, so it counts as on. */
async function fetchDiscreet(uid: string): Promise<boolean> {
  try {
    const res = await api.request<{ prefs?: Record<string, { v?: unknown } | undefined> }>(
      '/user/prefs',
      { asUid: uid }
    );
    return res.prefs?.[DISCREET_KEY]?.v === '1';
  } catch {
    return true;
  }
}

/** `GET /api/cycle/summary?today=` with the prayer date, as the website asks. */
export async function fetchRayhanahExcuse(uid: string, today: string): Promise<RayhanahExcuse> {
  const [res, discreet] = await Promise.all([
    api.request<unknown>('/cycle/summary', { query: { today }, asUid: uid }),
    fetchDiscreet(uid),
  ]);
  return { ...readExcuse(res), discreet };
}
