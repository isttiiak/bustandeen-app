import type { PrayerId, PrayerStatus, SalatDebt, SalatLog } from '../types';
import { PRAYER_IDS } from '../types';

// Small readers of the server's answers, as on the website.

const STATUSES: readonly string[] = ['completed', 'kaza', 'missed', 'pending'];

/** Old rows say `prayed` or `mosque` for a prayer done; anything unknown reads as not logged. */
export function normaliseStatus(raw: string | undefined): PrayerStatus {
  if (raw === 'prayed' || raw === 'mosque') return 'completed';
  return raw !== undefined && STATUSES.includes(raw) ? (raw as PrayerStatus) : 'pending';
}

/** A new person's first day: prayers that had begun before they started stay open (`utils/firstDay.ts`). */
export function firstDayOpen(
  debt: Pick<SalatDebt, 'firstDay'> | undefined,
  date: string,
  prayer: PrayerId
): boolean {
  const first = debt?.firstDay;
  return first?.date === date && first.notCounted.includes(prayer);
}

/** A date whose unmarked prayers can read as owed (web `isPastDay`): before the earliest open day, and not one of
 *  the dates the person is asked to confirm after the day-start switch (`confirmDates`). */
export function isPastDay(
  date: string,
  openDay: string,
  debt: Pick<SalatDebt, 'confirmDates'> | undefined
): boolean {
  return date < openDay && !debt?.confirmDates?.includes(date);
}

/** "Count kaza debt" is on unless the server says otherwise (an older server sends nothing). */
export function isCounting(debt: Pick<SalatDebt, 'counting'> | undefined): boolean {
  return debt?.counting !== false;
}

/** The log of a day with nothing marked: what a guest sees and what the server answers for a new day. */
export function emptySalatLog(date: string): SalatLog {
  const prayers = Object.fromEntries(PRAYER_IDS.map((id) => [id, { status: 'pending' }])) as Record<
    PrayerId,
    { status: PrayerStatus }
  >;
  return {
    _id: '',
    userId: '',
    date,
    prayers,
    nafl: { completed: false, types: [], rakat: 2 },
  };
}
