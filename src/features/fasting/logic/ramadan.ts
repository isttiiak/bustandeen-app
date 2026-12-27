import type { HijriDaySource, RamadanWindow } from '@bustandeen/core';

import { isOwnRecord } from '@/features/hijri/logic/answers';

import type { FastingLog, FastingStatus } from '../types';

// What the Ramadan page works out from its reads (web `components/ramadan/useRamadanPage.ts`, `utils/ramadan.ts`).
// Pure: the screen passes the time. A fast is kept by its civil date and a night by the fast that follows it, so a
// Hijri adjustment renumbers the days and loses nothing.

export interface FastTimes {
  sehri: Date;
  maghrib: Date;
}

export interface FastClock {
  /** What is counted down to: suhoor's end, or iftar. */
  next: 'suhoor' | 'iftar';
  until: Date;
  /** After Maghrib: tomorrow's suhoor. */
  tomorrow: boolean;
}

/** Before suhoor ends, that; then iftar; after Maghrib, tomorrow's suhoor (recomputed: dawn moves each day). */
export function fastClock(now: Date, today: FastTimes, tomorrow: FastTimes | null): FastClock {
  if (now < today.sehri) return { next: 'suhoor', until: today.sehri, tomorrow: false };
  if (now < today.maghrib) return { next: 'iftar', until: today.maghrib, tomorrow: false };
  return { next: 'suhoor', until: (tomorrow ?? today).sehri, tomorrow: true };
}

export type RamadanMoment =
  /** Before Ramadan. */
  | { kind: 'before' }
  /** `fast`: today's fast, 0 on the eve once the first night has begun. `night`: the fast whose night it is (or, by
   *  day, was), null on the evening after the last fast. */
  | { kind: 'in'; fast: number; night: number | null };

/** Where this moment is in the month. `night`: core `nightDate`. */
export function ramadanMoment(w: RamadanWindow, night: string): RamadanMoment {
  const nightNo = w.days.find((d) => d.date === night)?.dayNumber ?? null;
  if (w.active && w.todayNumber) return { kind: 'in', fast: w.todayNumber, night: nightNo };
  return nightNo === 1 ? { kind: 'in', fast: 0, night: 1 } : { kind: 'before' };
}

/** The month's Ramadan fasts by their number. Another kind of fast kept on such a date is not one of them. */
export function ramadanFasts(
  w: RamadanWindow,
  logOf: (date: string) => FastingLog | undefined
): Map<number, FastingStatus> {
  const m = new Map<number, FastingStatus>();
  for (const d of w.days) {
    const log = logOf(d.date);
    if (log?.category === 'ramadan') m.set(d.dayNumber, log.status);
  }
  return m;
}

/** The fast numbers of the dates that `test` accepts. */
export const daysWhere = (w: RamadanWindow, test: (date: string) => boolean): number[] =>
  w.days.filter((d) => test(d.date)).map((d) => d.dayNumber);

/** What Ramadan's first day rests on (web `ramadanStartBasis`). `source`: the Hijri source of that day. */
export type RamadanBasis =
  | { kind: 'announced' | 'forecast'; country: string }
  | { kind: 'manual' | 'ummAlQura' | 'own' | 'ownForecast' };

export function ramadanBasis(source: HijriDaySource, hijriYear: number): RamadanBasis {
  if (source.source === 'manual') return { kind: 'manual' };
  const r = source.record;
  if (source.source !== 'country' || !r) return { kind: 'ummAlQura' };
  const announced = r.hijriYear === hijriYear && r.hijriMonth === 9;
  if (isOwnRecord(r)) return { kind: announced ? 'own' : 'ownForecast' };
  return { kind: announced ? 'announced' : 'forecast', country: r.country };
}

/** Whether Ramadan's expected start may still move by a day: until its first day is over, and as long as the date itself
 *  is written as one of two (`openStart`). `today`: core `fastDate`. */
export const startMayChange = (first: string, today: string, openDate: string | null): boolean =>
  today <= first || openDate === 'thirtiethShaban' || openDate === 'firstRamadan';

/** Giving and helping (approved in P7-05); saved once the server keeps it. */
export const GIVING = ['gaveCharity', 'helpedSomeone', 'sharedIftar'] as const;
export type Giving = (typeof GIVING)[number];

/** When the counter day starts (`bustandeen_day_start_mode`, web). */
export type DayMode = 'fajr' | 'midnight' | 'maghrib';
