import type { FastTimes } from './ramadan';

// What Home's fasting card draws (D62). Pure: the card passes the time and the day's own times.

export interface FastProgress {
  /** What is counted down to. After Maghrib nothing is: the fast is over. */
  next: 'suhoor' | 'iftar';
  hours: number;
  minutes: number;
  /** The sun's place on the arch: 0 when suhoor ends, 1 at Maghrib. */
  at: number;
}

/** Where a kept fast stands now. The minutes still whole, as the arch of Home counts them: `now` is the start of the
 *  minute, so the one that is running is not counted. It never says 0 before the time itself. */
export function fastProgress(now: Date, { sehri, maghrib }: FastTimes): FastProgress | null {
  if (now >= maghrib) return null;
  const next = now < sehri ? 'suhoor' : 'iftar';
  const until = next === 'suhoor' ? sehri : maghrib;
  const left = Math.max(1, Math.ceil((+until - +now) / 60_000) - 1);
  return {
    next,
    hours: Math.floor(left / 60),
    minutes: left % 60,
    at: Math.max(0, (+now - +sehri) / (+maghrib - +sehri)),
  };
}

/** The fasts after today's, as [fewest, most]: they differ while the month's length is open. */
export const ramadanDaysLeft = (day: number, length: number, open: boolean): [number, number] =>
  open ? [Math.max(0, 29 - day), Math.max(0, 30 - day)] : [length - day, length - day];

/** Ramadan is named on Home from 30 days before it (owner, D62), like the make-up notice. */
export const RAMADAN_NAMED_FROM = 30;
