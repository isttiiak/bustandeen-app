import type { OpenRamadan } from '@/features/hijri/logic/openDay';

import type { FastTimes, RamadanBasis } from './ramadan';

// The month timetable (R5 item B, web `utils/ramadanSheet.ts`): which rows it has and what each one is. The dates are the
// Ramadan page's own window and the times core's own, so it always shows the same day and minute as that page. Pure.

export interface TimetableRow {
  /** 1-based number of the fast. */
  fast: number;
  /** The civil date at the place. */
  date: string;
  /** Null where the sun gives no times that day (a polar night). */
  times: FastTimes | null;
  /** The 30th while it is not known: a row of its own that says so, never a plain fast nor Eid. */
  possible: boolean;
  /** Still to come, and Eid by an announcement that the person's own dates do not follow: said so on the row. */
  mayBeEid: boolean;
  when: 'past' | 'today' | 'ahead';
}

/** `today`: core `fastDate`, so the row stays today's after Maghrib and turns at midnight at the place. */
export function timetableRows(
  w: Pick<OpenRamadan, 'days' | 'possible30'>,
  today: string,
  timesOf: (date: string) => FastTimes | null,
  mayBeEidOn: (date: string) => boolean
): TimetableRow[] {
  return w.days.map(({ date, dayNumber }) => ({
    fast: dayNumber,
    date,
    times: timesOf(date),
    possible: date === w.possible30,
    mayBeEid: date >= today && (date === w.possible30 || mayBeEidOn(date)),
    when: date === today ? 'today' : date < today ? 'past' : 'ahead',
  }));
}

export interface TimetableTen {
  from: number;
  /** The last sure fast: a possible 30th is in the group, not in its name. */
  to: number;
  days: OpenRamadan['days'];
  /** Open at first: the ten that holds today, the first before the month and the last after it. */
  current: boolean;
}

/** The month in its tens, as "Your month" groups it. */
export function timetableTens(
  w: Pick<OpenRamadan, 'days' | 'possible30'>,
  today: string
): TimetableTen[] {
  const at = w.days.findIndex((d) => d.date >= today);
  const now = Math.min(2, Math.floor((at === -1 ? w.days.length - 1 : at) / 10));
  return [0, 1, 2].map((i) => {
    const days = w.days.slice(i * 10, i * 10 + 10);
    const sure = days.filter((d) => d.date !== w.possible30);
    return { from: i * 10 + 1, to: i * 10 + sure.length, days, current: i === now };
  });
}

/** Whether the month's first day is known: announced by the person's country, or answered by them for this Ramadan. */
export const datesKnown = (basis: RamadanBasis): boolean =>
  basis.kind === 'announced' || basis.kind === 'own';
