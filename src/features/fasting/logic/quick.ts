import type { FastingDay, HaramFastId, HijriYmd } from '@bustandeen/core';

import { addDays } from '@/lib/days';

import type { FastingLog, VoluntaryKind } from '../types';

// Home's fasting card (web `utils/fastingQuick.ts`). It makes no ruling of its own: it reads core's day, as the
// Fasting page does, and logs what that page would suggest for today.

export type QuickFastPlan =
  /** Fasting is prohibited: the line says so, no Yes. */
  | { kind: 'haram'; id: HaramFastId }
  /** The Ramadan page keeps the log. */
  | { kind: 'ramadan' }
  /** A disliked day: Yes opens the Fasting page, which shows the note and asks (D40). */
  | { kind: 'caution' }
  /** Yes logs an intention of this kind. */
  | { kind: 'log'; voluntaryKind: VoluntaryKind };

export function quickFastPlan(rule: FastingDay): QuickFastPlan {
  if (rule.level === 'haram' && rule.haram) return { kind: 'haram', id: rule.haram };
  if (rule.level === 'ramadan') return { kind: 'ramadan' };
  if (rule.cautions.length > 0) return { kind: 'caution' };
  return { kind: 'log', voluntaryKind: rule.recommended[0] ?? 'general' };
}

/** The first of the next `days` days with a sunnah fast that may be kept, and its kind. */
export function nextSunnahFast(
  today: string,
  dayOf: (day: string) => { hijri: HijriYmd; rule: FastingDay },
  days = 7
): { day: string; kind: VoluntaryKind } | null {
  for (let i = 1; i <= days; i += 1) {
    const day = addDays(today, i);
    const { rule } = dayOf(day);
    const kind = rule.recommended[0];
    if (rule.level === 'normal' && kind) return { day, kind };
  }
  return null;
}

/** Whether Home shows the suhoor or iftar line: today's fast is intended or kept, or it is a Ramadan day that was not
 *  broken. Never on a day that is hers. */
export function isFastingDay(
  log: Pick<FastingLog, 'status'> | undefined,
  ramadan: boolean,
  excused: boolean
): boolean {
  if (excused || log?.status === 'broken') return false;
  return ramadan || !!log;
}
