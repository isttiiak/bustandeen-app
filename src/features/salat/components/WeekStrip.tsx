import { useTranslation } from 'react-i18next';

import { addDays } from '@/lib/days';
import { DayWheel } from '@/ui/DayWheel';

import { beforeCounting, DOT_CLASS, dayDot } from '../logic/calendar';
import type { SalatDayCount } from '../types';

/** The days shown after today, enough for a wide screen. */
const AHEAD = [1, 2, 3, 4, 5, 6];
/** The calendar button stands beside the wheel: this puts the chosen day in the middle of the page. */
const SHIFT = 28;

/**
 * The prayer dates up to today as a wheel, with a dot each. It turns back as far as the calendar does and takes the place of the
 * arrows in the arch (owner's phone tests, 2026-12-28 and 2026-12-29; the website shows seven days).
 */
export function WeekStrip({
  days,
  excused,
  known,
  since,
  selected,
  today,
  weekday,
  dayNumber,
  num,
  dayName,
  onPick,
}: {
  /** Oldest first. */
  days: readonly SalatDayCount[];
  /** Rayhanah days: a flower-coloured dot, never a missed one. Empty in discreet mode. */
  excused: ReadonlySet<string>;
  /** Her days are known. Before that a past day says nothing: it could be one of them. */
  known: boolean;
  /** The day counting began, or null while that is not known. */
  since: string | null;
  selected: string;
  today: string;
  /** The narrow weekday of a date ("T"). */
  weekday: (date: string) => string;
  /** The day of the month, in the person's digits. */
  dayNumber: (date: string) => string;
  /** A number in the person's digits. */
  num: (n: number) => string;
  /** "Today", "Yesterday" or the date, for the screen reader. */
  dayName: (date: string) => string;
  onPick: (date: string) => void;
}) {
  const { t } = useTranslation();
  const counts = new Map(days.map((d) => [d.date, d.completed]));
  return (
    <DayWheel
      dates={days.map((d) => d.date)}
      ahead={AHEAD.map((n) => addDays(today, n))}
      shift={SHIFT}
      selected={selected}
      today={today}
      onPick={onPick}
      testID="week-strip"
      dayTestID={(date) => `week-day-${date}`}
      day={(date) => {
        const completed = counts.get(date) ?? 0;
        const hers = excused.has(date);
        const silent =
          date > today ||
          (date !== today && (!known || (!hers && beforeCounting(date, completed, since))));
        return {
          top: date === today ? t('common.today') : weekday(date),
          number: dayNumber(date),
          dot: silent ? 'bg-ink/15' : hers ? 'bg-pink' : DOT_CLASS[dayDot(completed)],
          label: t('salatTracker.selectDay', {
            short: `${weekday(date)} ${dayNumber(date)}`,
            day: dayName(date),
          }),
          hint: silent
            ? undefined
            : hers
              ? t('salatTracker.excusedPrayer')
              : t('salatTracker.prayedOfFive', { done: num(completed), total: num(5) }),
        };
      }}
    />
  );
}
