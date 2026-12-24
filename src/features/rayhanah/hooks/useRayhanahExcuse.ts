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
  /** All five prayers are excused: nothing to log. */
  wholeDay: boolean;
  /** The day is in the running episode, from its first day on (its fast is excused, also when some prayers are not). */
  running: boolean;
  /** The prayers excused on a day her days started or ended. */
  prayers: PrayerId[];
}

const NONE: DayExcuse = { wholeDay: false, running: false, prayers: [] };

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
  const running = data.activeStart !== null && date >= data.activeStart;
  // On the day it started the server may excuse only the prayers from then on; the ones before stay hers to log.
  const partial = data.partialDays.find((d) => d.date === date);
  return {
    running,
    wholeDay: running && (!partial || partial.excused.length === 5),
    prayers: partial?.excused ?? [],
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

/** Discreet mode (web `useDiscreet`): nothing on the screen may say or hint at her days. On until it is known. */
export function useDiscreet(): boolean {
  const { female, data } = useExcuseRead();
  return female && (data?.discreet ?? true);
}
