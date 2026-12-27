import { addDays } from '@/lib/days';

import type { SalatAnalytics, SalatPrayerStats } from '../types';

// The Salat analytics screen (web `useSalatAnalyticsPage`, `SalatAnalyticsSummary`, `SalatPerPrayerCards`,
// v5.203.1). The server counts; this file only picks the window and turns counts into the shares drawn.

/** "All time": the server clamps the window to when tracking began or the last reset. */
export const ALL_TIME_DAYS = 3650;
export const PERIODS = [7, 30, 90, 365, ALL_TIME_DAYS] as const;
export type Period = (typeof PERIODS)[number];

/** A calendar month, 1-based. */
export interface MonthSel {
  year: number;
  month: number;
}

/** The month of a prayer date (before Fajr on the 1st it is still last month). */
export const monthOf = (day: string): MonthSel => ({
  year: Number(day.slice(0, 4)),
  month: Number(day.slice(5, 7)),
});

/**
 * The analytics window for a chosen month, or the period when none is chosen. The current month counts the days
 * so far; a past month all its days. `until` is only the window's end and never after today: the request keeps
 * the real prayer date as `today` (the server refuses another).
 */
export function analyticsWindow(
  month: MonthSel | null,
  days: number,
  today: string
): { days: number; until?: string } {
  if (!month) return { days };
  const { year, month: m } = month;
  const mm = String(m).padStart(2, '0');
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const lastDay = `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`;
  const isCurrent = today.startsWith(`${year}-${mm}`);
  return {
    days: isCurrent ? Number(today.slice(8)) : daysInMonth,
    until: isCurrent || lastDay > today ? today : lastDay,
  };
}

/** A month can be picked once it has begun. */
export const monthOpen = (year: number, month: number, today: string): boolean =>
  `${year}-${String(month).padStart(2, '0')}` <= today.slice(0, 7);

/** How many of her wholly excused days are in the window of `days` prayer dates ending on `until`: the server leaves
 *  them out of `totalDays`. */
export function excusedInWindow(
  whole: ReadonlySet<string>,
  window: { days: number; until: string }
): number {
  const from = addDays(window.until, 1 - window.days);
  return [...whole].filter((d) => d >= from && d <= window.until).length;
}

/** The "showing N of M days" note: a start or reset shortened the window (not for "All time"). Her excused days did not
 *  (web v5.206.0). `excused`: how many are in the window, or null while her days are not known: no note then. */
export const showResetNote = (
  data: Pick<SalatAnalytics, 'totalDays' | 'periodDays'>,
  days: number,
  excused: number | null = 0
) => excused !== null && data.totalDays + excused < data.periodDays && days !== ALL_TIME_DAYS;

/** Jumu'ah attendance in percent, or null: none for a sister (not obligatory for women, Sunan Abū Dāwūd
 *  1067, as the website) or with no Friday in the window. */
export function jumuahRate(
  data: Pick<SalatAnalytics, 'fridayCount' | 'jumuahAttendedCount'>,
  sister: boolean
): number | null {
  if (sister || data.fridayCount <= 0) return null;
  return Math.round((data.jumuahAttendedCount / data.fridayCount) * 100);
}

/** The breakdown bar's shares (Done, Kaza, Miss) in percent of all prayers in the window. */
export function breakdownShares(
  data: Pick<
    SalatAnalytics,
    'completedCount' | 'kazaCount' | 'missedCount' | 'totalPossiblePrayers'
  >
): { done: number; kaza: number; missed: number } {
  const all = data.totalPossiblePrayers;
  if (all <= 0) return { done: 0, kaza: 0, missed: 0 };
  return {
    done: (data.completedCount / all) * 100,
    kaza: (data.kazaCount / all) * 100,
    missed: (data.missedCount / all) * 100,
  };
}

export const EMPTY_PRAYER_STATS: SalatPrayerStats = {
  completed: 0,
  kaza: 0,
  missed: 0,
  pending: 0,
  mosque: 0,
  jamat: 0,
  tasbeeh: 0,
  currentStreak: 0,
  bestStreak: 0,
};

/** One prayer's card: Done and Kaza count as prayed, out of the window's days. */
export function prayerShare(
  stats: SalatPrayerStats | undefined,
  totalDays: number
): { stats: SalatPrayerStats; done: number; pct: number } {
  const s = stats ?? EMPTY_PRAYER_STATS;
  const done = s.completed + s.kaza;
  return { stats: s, done, pct: totalDays > 0 ? Math.round((done / totalDays) * 100) : 0 };
}
