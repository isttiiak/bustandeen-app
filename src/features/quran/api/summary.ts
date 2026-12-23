import { getUserTimezoneOffset } from '@bustandeen/core';

import { api } from '@/lib/api';

export interface QuranToday {
  /** Ayat read on the counter day asked for. */
  ayat: number;
  /** The daily goal; 0 is none. */
  goal: number;
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** Today's reading (`GET /api/quran/summary?today=`, web `useQuranSummary`), only what the Ramadan page shows.
 *  `today` is the counter day. */
export async function fetchQuranToday(uid: string, today: string): Promise<QuranToday> {
  const res = await api.request<{ todayAyat?: unknown; profile?: { dailyGoalAyat?: unknown } }>(
    '/quran/summary',
    { query: { today, timezoneOffset: String(getUserTimezoneOffset()) }, asUid: uid }
  );
  return { ayat: count(res?.todayAyat), goal: count(res?.profile?.dailyGoalAyat) };
}
