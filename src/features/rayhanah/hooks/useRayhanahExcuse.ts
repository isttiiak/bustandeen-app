import { useAccountGender } from '@/features/auth/profile';
import { salatToday } from '@/features/salat/logic/salatDay';
import type { PrayerId } from '@/features/salat/types';
import { useOwnedQuery } from '@/lib/query';

import { fetchRayhanahExcuse } from '../api/excused';

// Read only for a sister, as on the website. Domain `cycle` is kept in memory only, never written to the phone
// by the query cache (`MEMORY_ONLY_DOMAINS`).

export interface DayExcuse {
  /** The whole day is within her days: nothing to log. */
  wholeDay: boolean;
  /** The prayers excused on a day her days started or ended. */
  prayers: PrayerId[];
}

const NONE: DayExcuse = { wholeDay: false, prayers: [] };

export function useRayhanahExcuse(date: string): DayExcuse {
  const female = useAccountGender() === 'female';
  const today = salatToday();
  const { data } = useOwnedQuery({
    domain: 'cycle',
    key: ['excuse', today],
    fetch: (uid) => fetchRayhanahExcuse(uid, today),
    enabled: female,
    staleTime: 60_000,
  });
  if (!female || !data) return NONE;
  return {
    wholeDay: data.activeStart !== null && date >= data.activeStart,
    prayers: data.partialDays.find((d) => d.date === date)?.excused ?? [],
  };
}
