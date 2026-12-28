import type { CycleActive, CycleLog, CycleRecord, EpisodeType, School } from '../types';

// What her page asks, and when (web `utils/rayhanahState.ts` and `useRayhanahPage.ts`, v5.242.0). Pure.

/** Whole days from one date to another (calendar arithmetic, no time zone involved). */
export const daysFrom = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** The longest days, as the server has them (`cycle.service.ts` HAYD_MAX, NIFAS_MAX). */
export const maxDaysOf = (type: EpisodeType, school: School): number =>
  type === 'nifas' ? 40 : school === 'hanafi' ? 10 : 15;

/** The last day a period excuses: its end, or the day she chose. Null while it is open. */
export function excusedUntil(log: Pick<CycleLog, 'endDate' | 'lastExcusedDay'>): string | null {
  const chosen = log.lastExcusedDay;
  if (chosen === null) return log.endDate;
  return log.endDate === null || chosen < log.endDate ? chosen : log.endDate;
}

/** Her usual number of days, from the periods that have ended. Null without any. */
export function usualLength(record: CycleRecord, except?: CycleLog): number | null {
  const days = record.logs.flatMap((l) => {
    const until = excusedUntil(l);
    if (l.type !== 'hayd' || !l.endDate || !until || l === except) return [];
    const n = daysFrom(l.startDate, until) + 1;
    return n >= 1 && n <= 15 ? [n] : [];
  });
  return days.length > 0 ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null;
}

export interface LastDayQuestion {
  log: CycleLog;
  /** Counted from the first day, today included while it is open. */
  dayCount: number;
  maxDays: number;
  /** Shorter than the longest length, or null. */
  usual: number | null;
  /** The last day she can choose. */
  latest: string;
}

/** A period that has ended is asked about only while it is recent. */
const ASK_FINISHED_FOR_DAYS = 30;

/** The period whose last excused day she can choose: it passed the longest days of her school. */
export function lastDayQuestion(record: CycleRecord, today: string): LastDayQuestion | null {
  const log = record.logs[0];
  // Until she chooses a school, the majority's longest days hold (15), as on the server (owner, 2026-12-29, D60).
  if (!log) return null;
  if (log.endDate === null ? !record.active : daysFrom(log.endDate, today) > ASK_FINISHED_FOR_DAYS)
    return null;
  const latest = log.endDate ?? today;
  const dayCount = daysFrom(log.startDate, latest) + 1;
  const maxDays = maxDaysOf(log.type, record.school);
  if (dayCount <= maxDays) return null;
  const usual = log.type === 'hayd' ? usualLength(record, log) : null;
  return {
    log,
    dayCount,
    maxDays,
    usual: usual !== null && usual < maxDays ? usual : null,
    latest,
  };
}

/** Days past her usual length before "Is it still going?", and between two such questions. */
const ASK_AFTER = 2;

/** A period she forgot to end goes on excusing her days, so she is asked. Never past the longest days: the other question
 *  takes over there. */
export function asksStillGoing(record: CycleRecord, today: string): boolean {
  const { active } = record;
  if (!active || active.type !== 'hayd' || active.beyondMax || active.lastExcusedDay) return false;
  if (active.dayCount < (usualLength(record) ?? record.avgPeriodDays) + ASK_AFTER) return false;
  return !active.stillGoingOn || daysFrom(active.stillGoingOn, today) >= ASK_AFTER;
}

/** A question on her page that she has not answered: her last excused day, or "Is it still going?". */
export function questionWaits(record: CycleRecord, today: string): boolean {
  const lastDay = lastDayQuestion(record, today);
  return (!!lastDay && lastDay.log.lastExcusedDay === null) || asksStillGoing(record, today);
}

/** The newest ended period, for "Ended too early?": offered for three days, while nothing goes on. */
export function endedLately(record: CycleRecord, today: string): CycleLog | null {
  const log = record.logs.find((l) => l.endDate !== null);
  if (record.active || !log?.endDate) return null;
  const since = daysFrom(log.endDate, today);
  return since >= 0 && since <= 3 ? log : null;
}

/** The week she is in, counted back from the expected date over 40 weeks (server `weeksAlong`, so it also counts offline). */
export function pregnancyWeek(dueDate: string | null, today: string): number | null {
  if (!dueDate) return null;
  const weeks = 40 - Math.ceil(daysFrom(today, dueDate) / 7);
  return Number.isFinite(weeks) ? Math.max(0, Math.min(42, weeks)) : null;
}

/** Whether a running period excuses this day: up to the last excused day she chose, if she did (web `activeExcuses`). */
export const excusesOn = (active: Pick<CycleActive, 'lastExcusedDay'>, day: string): boolean =>
  active.lastExcusedDay === null || day <= active.lastExcusedDay;
