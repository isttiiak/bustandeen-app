import type { RamadanWindow } from '@bustandeen/core';

import { addDays } from '@/lib/days';

import type { CycleRecord } from '../types';
import { daysFrom } from './record';

// When her next period may begin (web `RayhanahArch`, `useRayhanahPage`). The date is the server's own estimate; here is
// only whether it still says something, and which days of Ramadan it touches. It excuses nothing: prayers and fasts count
// until she notes a start.

export interface Expected {
  /** The day it may begin. */
  start: string;
  /** Days until then; negative once it has passed. */
  inDays: number;
  /** Her usual number of days between two starts. */
  cycleDays: number;
  /** False: her periods do not give a rhythm yet, so the server took 28 days for everyone. */
  own: boolean;
}

/** Null when there is nothing honest to say: on her days, expecting, nothing noted, after a birth (the last period was
 *  before the pregnancy), or when a whole cycle has passed since without a word. */
export function expectedPeriod(record: CycleRecord, today: string): Expected | null {
  const { prediction, active, pregnancy, logs } = record;
  if (!prediction || active || pregnancy || logs[0]?.type !== 'hayd') return null;
  const inDays = daysFrom(today, prediction.nextStart);
  if (inDays < -prediction.cycleDays) return null;
  return {
    start: prediction.nextStart,
    inDays,
    cycleDays: prediction.cycleDays,
    own: prediction.basedOn > 0,
  };
}

/** From this many days before Ramadan her page helps to plan it. */
const PLAN_AHEAD = 60;

export interface RamadanPlan {
  /** Her expected days inside Ramadan, one entry per period, with the fasts by their number. */
  spans: { from: string; to: string; firstFast: number; lastFast: number }[];
  /** How many fasts would then be made up later. */
  fasts: number;
}

/** Her expected days in the Ramadan that is near or running. Null when it is far, or when the estimate has already passed:
 *  every later one would then be wrong too. */
export function ramadanPlan(
  expected: Expected | null,
  periodDays: number,
  /** `possible30`: the 30th while it may still be Eid. It is not counted as a fast. */
  w: (RamadanWindow & { possible30?: string | null }) | null
): RamadanPlan | null {
  const first = w?.days[0];
  const last = w?.days.at(-1);
  if (!expected || !w || !first || !last || expected.inDays < 0) return null;
  if (!w.active && (w.daysUntil <= 0 || w.daysUntil > PLAN_AHEAD)) return null;
  const spans: RamadanPlan['spans'] = [];
  for (let start = expected.start; start <= last.date; start = addDays(start, expected.cycleDays)) {
    const end = addDays(start, periodDays - 1);
    const inside = w.days.filter(
      (d) => d.date >= start && d.date <= end && d.date !== w.possible30
    );
    const [a, b] = [inside[0], inside.at(-1)];
    if (a && b)
      spans.push({ from: a.date, to: b.date, firstFast: a.dayNumber, lastFast: b.dayNumber });
  }
  // Ramadan is running and none is left in it: one that has been is no reason to say that there was none.
  if (w.active && spans.length === 0) return null;
  return { spans, fasts: spans.reduce((n, s) => n + s.lastFast - s.firstFast + 1, 0) };
}
