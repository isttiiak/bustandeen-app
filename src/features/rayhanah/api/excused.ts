import { api } from '@/lib/api';

import type { PrayerId } from '@/features/salat/types';
import { PRAYER_IDS } from '@/features/salat/types';

// Rayhanah before its own wave (P4-06, owner 2026-12-07): the Salat tab only needs to know which prayers her days
// excuse, as on the website (`useCycleActive`, `useExcusedPrayers`). Only those fields are kept from the answer;
// the rest of her record is dropped here and never stored, logged or sent anywhere (CLAUDE.md rule 7).

export interface RayhanahExcuse {
  /** The first day of the episode still going on; every prayer from that day is excused. Null when none. */
  activeStart: string | null;
  /** The days an episode started or ended, with the prayers they excuse (the server works them out). */
  partialDays: { date: string; excused: PrayerId[] }[];
  /** Her episodes as day spans only (P7-04: fasts), the running one with no end. Type, marks and notes are
   *  dropped. */
  intervals: { start: string; end: string | null }[];
  /** An episode is going on now. */
  active: boolean;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isPrayer = (v: unknown): v is PrayerId =>
  typeof v === 'string' && (PRAYER_IDS as readonly string[]).includes(v);

export function readExcuse(res: unknown): RayhanahExcuse {
  const r = (res ?? {}) as {
    active?: { startDate?: unknown } | null;
    partialDays?: unknown;
    logs?: unknown;
  };
  const start = r.active?.startDate;
  const partial = Array.isArray(r.partialDays) ? r.partialDays : [];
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
    partialDays: partial.flatMap((d: unknown) => {
      const day = d as { date?: unknown; excused?: unknown };
      if (typeof day.date !== 'string' || !DAY.test(day.date) || !Array.isArray(day.excused))
        return [];
      return [{ date: day.date, excused: day.excused.filter(isPrayer) }];
    }),
  };
}

/** `GET /api/cycle/summary?today=` with the prayer date, as the website asks. */
export async function fetchRayhanahExcuse(uid: string, today: string): Promise<RayhanahExcuse> {
  const res = await api.request<unknown>('/cycle/summary', { query: { today }, asUid: uid });
  return readExcuse(res);
}
