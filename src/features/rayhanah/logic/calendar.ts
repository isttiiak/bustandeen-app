import { addDays } from '@/lib/days';

import type { CycleRecord } from '../types';
import type { Expected } from './expected';
import { daysFrom } from './record';

// What her month calendar marks (web `components/CycleCalendar.tsx`). Expected and fertile days are estimates: they excuse
// nothing and are never saved.

export type DayMark = 'hayd' | 'nifas' | 'expected' | 'ovulation' | 'fertile';

/** As on the website: the next three periods, and ovulation about 14 days before each, with two days on both sides. */
const PERIODS_AHEAD = 3;
const OVULATION_BEFORE = 14;
const FERTILE_AROUND = 2;

/** The mark of every day that has one. A noted day wins over an estimate, an expected period over a fertile day. */
export function calendarMarks(
  record: CycleRecord,
  /** `expectedPeriod`. Once its day has passed it says nothing about the later ones either. */
  expected: Expected | null,
  fertile: boolean,
  today: string
): Map<string, DayMark> {
  const marks = new Map<string, DayMark>();
  const put = (day: string, mark: DayMark) => {
    if (!marks.has(day)) marks.set(day, mark);
  };
  for (const l of record.logs)
    for (let d = l.startDate; d <= (l.endDate ?? today); d = addDays(d, 1)) put(d, l.type);
  if (!expected || expected.inDays < 0) return marks;
  const starts = Array.from({ length: PERIODS_AHEAD }, (_, i) =>
    addDays(expected.start, i * expected.cycleDays)
  );
  for (const s of starts)
    for (let i = 0; i < record.avgPeriodDays; i++) put(addDays(s, i), 'expected');
  // Only from her own rhythm, never from the 28 days assumed for everyone.
  if (!fertile || !expected.own) return marks;
  for (const s of starts) {
    const middle = addDays(s, -OVULATION_BEFORE);
    put(middle, 'ovulation');
    for (let i = -FERTILE_AROUND; i <= FERTILE_AROUND; i++) put(addDays(middle, i), 'fertile');
  }
  return marks;
}

/** Which day of a noted period this is, or of her cycle, counted from the last start. Null for a day to come, before her
 *  first period, after a birth, or when it is too long ago to mean anything. */
export function cycleDay(record: CycleRecord, day: string, today: string): number | null {
  if (day > today) return null;
  const log = record.logs.find((l) => l.startDate <= day);
  if (!log) return null;
  const n = daysFrom(log.startDate, day) + 1;
  const inside = day <= (log.endDate ?? today);
  return inside || (log.type === 'hayd' && n <= 60 && !record.pregnancy) ? n : null;
}

/** The months she can turn to: from her first noted period to the last expected one. */
export function monthRange(
  record: CycleRecord,
  marks: ReadonlyMap<string, DayMark>,
  today: string
): { first: string; last: string } {
  const days = [today, ...record.logs.map((l) => l.startDate), ...marks.keys()].sort();
  return { first: days[0]!.slice(0, 7), last: days.at(-1)!.slice(0, 7) };
}
