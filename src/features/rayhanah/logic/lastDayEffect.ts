import { addDays } from '@/lib/days';

import { daysFrom, type LastDayQuestion } from './record';

/** What choosing `last` as her last excused day would mean, in the website's words (`RayhanahLastDay` `effect`). */
export type LastDayEffect =
  | { kind: 'tomorrow' | 'today' }
  | { kind: 'from'; from: string }
  /** `past`: days already gone whose prayers she then logs or makes up. */
  | { kind: 'past'; from: string; past: number };

export function lastDayEffect(
  last: string,
  { latest }: Pick<LastDayQuestion, 'latest'>,
  today: string
): LastDayEffect {
  const from = addDays(last, 1);
  if (from > today) return { kind: 'tomorrow' };
  if (from === today) return { kind: 'today' };
  // Of a finished period only its own days change; the ones after it already count.
  const past = daysFrom(last, latest < today ? latest : addDays(today, -1));
  return past > 0 ? { kind: 'past', from, past } : { kind: 'from', from };
}
