import type { CycleRecord } from '../types';
import { expectedPeriod } from './expected';
import { asksStillGoing, excusesOn, lastDayQuestion } from './record';

export type HomeRow =
  | { kind: 'day'; day: number; asks: 'lastDay' | 'stillGoing' | null }
  | { kind: 'soon'; inDays: number; own: boolean };

/** What Home says about her days (web `useHomeData`): nothing on ordinary ones. */
export function homeRow(record: CycleRecord, today: string): HomeRow | null {
  const { active } = record;
  if (active) {
    if (!excusesOn(active, today)) return null;
    const asks =
      active.lastExcusedDay === null && lastDayQuestion(record, today)
        ? 'lastDay'
        : asksStillGoing(record, today)
          ? 'stillGoing'
          : null;
    return { kind: 'day', day: active.dayCount, asks };
  }
  const next = expectedPeriod(record, today);
  return next && next.inDays >= 0 && next.inDays <= 3
    ? { kind: 'soon', inDays: next.inDays, own: next.own }
    : null;
}
