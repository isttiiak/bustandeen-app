import { getUserTimezoneOffset } from '@bustandeen/core';

import { api } from '@/lib/api';

import type { HifzDay, HifzEntry, HifzState } from '../types';

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

interface SummaryAnswer {
  profile?: { dailyNewTarget?: number; dailyRevisionTarget?: number };
  today?: { newCount?: number; revisionCount?: number };
  streak?: number;
  totals?: Partial<Record<HifzState | 'total', number>>;
  heatmap?: { surah: number; memorised: number; solid: number }[];
}
interface QueueAnswer {
  due?: HifzEntry[];
  nextNew?: HifzDay['nextNew'];
}

/** Targets, streak, totals and what is due on `today`, the counter day (CLAUDE.md rule 5). */
export async function fetchHifz(uid: string, today: string): Promise<HifzDay> {
  const opts = {
    query: { today, timezoneOffset: String(getUserTimezoneOffset()) },
    asUid: uid,
  };
  const [s, q] = await Promise.all([
    api.request<SummaryAnswer>('/hifz/summary', opts),
    api.request<QueueAnswer>('/hifz/queue', opts),
  ]);
  return {
    targets: {
      dailyNewTarget: count(s?.profile?.dailyNewTarget),
      dailyRevisionTarget: count(s?.profile?.dailyRevisionTarget),
    },
    today: {
      newCount: count(s?.today?.newCount),
      revisionCount: count(s?.today?.revisionCount),
    },
    streak: count(s?.streak),
    totals: {
      new: count(s?.totals?.new),
      learning: count(s?.totals?.learning),
      consolidating: count(s?.totals?.consolidating),
      solid: count(s?.totals?.solid),
      total: count(s?.totals?.total),
    },
    surahs: (s?.heatmap ?? []).map(({ surah, memorised, solid }) => ({ surah, memorised, solid })),
    due: (q?.due ?? []).map(({ surah, ayah, state, dueDate }) => ({ surah, ayah, state, dueDate })),
    nextNew: q?.nextNew ? { surah: q.nextNew.surah, ayah: q.nextNew.ayah } : null,
  };
}
