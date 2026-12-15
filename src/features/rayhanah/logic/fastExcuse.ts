import type { RayhanahExcuse } from '../api/excused';

// Whether her days excuse the fast of a date (web `components/ramadan/useRamadanPage.ts` `isExcused`): a day inside
// an episode, from its first day to its last; the running one up to today's fast date; an episode with no end that
// is not running counts only its first day. Worked out on screen only: never stored, logged or sent (rule 7).

export function isFastExcused(
  excuse: Pick<RayhanahExcuse, 'intervals' | 'active'> | undefined,
  day: string,
  today: string
): boolean {
  if (!excuse) return false;
  return excuse.intervals.some(({ start, end }) => {
    const last = end ?? (excuse.active ? today : start);
    return start <= day && day <= last;
  });
}
