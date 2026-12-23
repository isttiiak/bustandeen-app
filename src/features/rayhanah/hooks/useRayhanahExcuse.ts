import { useAccountGender } from '@/features/auth/profile';
import { salatToday } from '@/features/salat/logic/salatDay';
import type { PrayerId } from '@/features/salat/types';
import { useOwnedQuery } from '@/lib/query';

import { fastDate } from '@bustandeen/core';

import { fetchRayhanahExcuse } from '../api/excused';
import { isFastExcused } from '../logic/fastExcuse';

// Read only for a sister, as on the website. Domain `cycle` is kept in memory only, never written to the phone
// by the query cache (`MEMORY_ONLY_DOMAINS`).

export interface DayExcuse {
  /** The whole day is within her days: nothing to log. */
  wholeDay: boolean;
  /** The prayers excused on a day her days started or ended. */
  prayers: PrayerId[];
}

const NONE: DayExcuse = { wholeDay: false, prayers: [] };

/** Her summary, for a sister only, under the prayer date the website asks with. */
function useExcuseRead() {
  const female = useAccountGender() === 'female';
  const today = salatToday();
  const { data } = useOwnedQuery({
    domain: 'cycle',
    key: ['excuse', today],
    fetch: (uid) => fetchRayhanahExcuse(uid, today),
    enabled: female,
    staleTime: 60_000,
  });
  return { female, data };
}

export function useRayhanahExcuse(date: string): DayExcuse {
  const { female, data } = useExcuseRead();
  if (!female || !data) return NONE;
  return {
    wholeDay: data.activeStart !== null && date >= data.activeStart,
    prayers: data.partialDays.find((d) => d.date === date)?.excused ?? [],
  };
}

/** Whether her days excuse a fast date (P7-04), for the Ramadan and Fasting screens. Always false for a brother. */
export function useFastExcused(now: Date = new Date()): (day: string) => boolean {
  const { female, data } = useExcuseRead();
  const today = fastDate(now);
  return (day) => female && isFastExcused(data, day, today);
}

/** Whether her days are known. Nothing is written for her on its own (an intention counted at Maghrib) before that. */
export function useExcuseKnown(): boolean {
  const { female, data } = useExcuseRead();
  return !female || data !== undefined;
}
