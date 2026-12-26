import type { TFunction } from 'i18next';

import { civil } from '@/features/events/logic/text';
import type { Lang } from '@/lib/i18n';

import { namedDay, type AskedMonth, type Question } from './answers';

// The words of the questions about when a month began where the person is.

/** "Monday 8 February": the day an answer names, which for Dhul Ḥijjah is Eid al-Aḍḥā. `today` says so before it. */
export function answerDate(
  month: AskedMonth,
  start: string,
  lang: Lang,
  t: TFunction,
  today?: string
): string {
  const day = namedDay(month, start);
  const date = civil(day, lang, { weekday: 'long', day: 'numeric', month: 'long' });
  return day === today ? t('hijriAsk.todayDate', { date }) : date;
}

export function questionTitle({ kind, past, month }: Question, t: TFunction): string {
  if (kind === 'tomorrow') return t('hijriAsk.eidTomorrow');
  if (kind === 'today') return t('hijriAsk.eidToday');
  if (month.month === 9) return t(past ? 'hijriAsk.firstFastPast' : 'hijriAsk.firstFast');
  if (month.month === 10) return t(past ? 'hijriAsk.eidPast' : 'hijriAsk.eid');
  return t('hijriAsk.adha');
}

/** The words that change with the month asked about. */
export const MONTH_TEXT = {
  9: { name: 'hijriAsk.ramadan', saved: 'hijriAsk.savedRamadan', two: 'hijriAsk.twoRamadan' },
  10: { name: 'hijriAsk.eidFitr', saved: 'hijriAsk.savedEid', two: 'hijriAsk.twoEid' },
  12: { name: 'hijriAsk.eidAdha', saved: 'hijriAsk.savedAdha', two: 'hijriAsk.twoAdha' },
} as const satisfies Record<AskedMonth, Record<'name' | 'saved' | 'two', string>>;
