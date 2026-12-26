import type { TFunction } from 'i18next';

import { civil, hijriMonth } from '@/features/events/logic/text';
import type { Lang } from '@/lib/i18n';

import { namedDay, type Question } from './answers';

// The words of the questions about when a month began where the person is.

/** "Monday 8 February": the day an answer names, which for Dhul Ḥijjah is Eid al-Aḍḥā. `today` says so before it. */
export function answerDate(
  month: number,
  start: string,
  lang: Lang,
  t: TFunction,
  today?: string
): string {
  const day = namedDay(month, start);
  const date = civil(day, lang, { weekday: 'long', day: 'numeric', month: 'long' });
  return day === today ? t('hijriAsk.todayDate', { date }) : date;
}

export function questionTitle({ kind, past, month }: Question, lang: Lang, t: TFunction): string {
  if (kind === 'tomorrow') return t('hijriAsk.eidTomorrow');
  if (kind === 'today') return t('hijriAsk.eidToday');
  if (month.month === 9) return t(past ? 'hijriAsk.firstFastPast' : 'hijriAsk.firstFast');
  if (month.month === 10) return t(past ? 'hijriAsk.eidPast' : 'hijriAsk.eid');
  if (month.month === 12) return t('hijriAsk.adha');
  return t(past ? 'hijriAsk.monthPast' : 'hijriAsk.month', {
    month: hijriMonth(month.month, lang),
  });
}

/** The words that change with the month asked about: Ramadan and the two Eids have their own. */
const MONTH_TEXT = {
  9: { name: 'hijriAsk.ramadan', saved: 'hijriAsk.savedRamadan', two: 'hijriAsk.twoRamadan' },
  10: { name: 'hijriAsk.eidFitr', saved: 'hijriAsk.savedEid', two: 'hijriAsk.twoEid' },
  12: { name: 'hijriAsk.eidAdha', saved: 'hijriAsk.savedAdha', two: 'hijriAsk.twoAdha' },
} as const;
const textOf = (month: number) =>
  month === 9 || month === 10 || month === 12 ? MONTH_TEXT[month] : null;

/** "Eid al-Fitr", "Shaʿbān": what an answer is for. */
export function askedName(month: number, lang: Lang, t: TFunction): string {
  const text = textOf(month);
  return text ? t(text.name) : hijriMonth(month, lang);
}

export function savedText(month: number, date: string, lang: Lang, t: TFunction): string {
  const text = textOf(month);
  return text
    ? t(text.saved, { date })
    : t('hijriAsk.savedMonth', { month: hijriMonth(month, lang), date });
}

export function twoDatesTitle(month: number, lang: Lang, t: TFunction): string {
  const text = textOf(month);
  return text ? t(text.two) : t('hijriAsk.twoMonth', { month: hijriMonth(month, lang) });
}
