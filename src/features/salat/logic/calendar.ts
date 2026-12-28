import type { ColorName } from '@/theme/tokens';

import type { SalatDayCount } from '../types';

// The week strip, month calendar and quick-mark kaza dates (web `SalatWeekStrip`, `SalatMonthCalendar`,
// `salatParts.tsx` `dayDotClass` / `MissedDayChips`, v5.203.1). Dates are prayer dates (rule 5) as the server
// counts them; nothing is counted here.

/** A day's dot: all five, three or more, one or more, none (web `dayDotClass`). */
export function dayDot(completed: number): Extract<ColorName, `data-${string}`> {
  if (completed >= 5) return 'data-good';
  if (completed >= 3) return 'data-mid';
  if (completed >= 1) return 'data-low';
  return 'data-none';
}

/** The dot's class (full names, so the style compiler sees them). */
export const DOT_CLASS: Record<ReturnType<typeof dayDot>, string> = {
  'data-good': 'bg-data-good',
  'data-mid': 'bg-data-mid',
  'data-low': 'bg-data-low',
  'data-none': 'bg-data-none',
};

/** Count per date from the analytics reply's 90 days. */
export const countsByDate = (days: readonly SalatDayCount[] = []): Map<string, number> =>
  new Map(days.map((d) => [d.date, d.completed]));

/** The month `delta` months from `YYYY-MM`. */
export function shiftMonth(month: string, delta: number): string {
  const [y = 1970, m = 1] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** The calendar grid of a month, Sunday first as on the website: null for the blanks before day 1. */
export function monthCells(month: string): (string | null)[] {
  const [y = 1970, m = 1] = month.split('-').map(Number);
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];
}

/** A real calendar date in `YYYY-MM-DD` (not 2026-02-31 or 2026-00-10). */
export function isRealDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y = 0, m = 0, d = 0] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) === ymd;
}

/** A calendar day can be opened: not after today, not before the salat start (`bustandeen_salat_start_date`). */
export const canOpenDay = (date: string, today: string, start: string | null): boolean =>
  date <= today && (start ? date >= start : true);

/** Days before the earliest open one with a prayer not prayed, newest first (web `MissedDayChips`). Excused days are
 *  not owed; while they are not known yet no day is offered. Nor are the days from `waiting` on, which wait for an
 *  auto-mark check-in (the website still lists those). */
export function missedDays(
  counts: Map<string, number>,
  openDay: string,
  excused: { whole: ReadonlySet<string>; unsettled?: readonly string[]; known: boolean },
  waiting: string | null = null
): string[] {
  if (!excused.known) return [];
  return [...counts.entries()]
    .filter(
      ([d, c]) => d < openDay && c < 5 && !excused.whole.has(d) && !excused.unsettled?.includes(d)
    )
    .filter(([d]) => waiting === null || d < waiting)
    .map(([d]) => d)
    .sort((a, b) => b.localeCompare(a));
}

const CHIPS_PER_ROW = 5;
const INITIAL_ROWS = 1;
const MAX_EXPANDED_ROWS = 3;

/** How many chips show, and whether there is a "more" link (web: one row of five, three rows when opened). */
export function chipsShown(
  total: number,
  expanded: boolean
): { visible: number; hasMore: boolean } {
  return {
    visible: expanded
      ? Math.min(total, CHIPS_PER_ROW * MAX_EXPANDED_ROWS)
      : Math.min(total, CHIPS_PER_ROW * INITIAL_ROWS),
    hasMore: total > CHIPS_PER_ROW * INITIAL_ROWS,
  };
}
