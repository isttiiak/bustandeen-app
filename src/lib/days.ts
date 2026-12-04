// Every "today" in the app, in one place (CLAUDE.md rule 5). One rule carries the Islamic ones: a day runs
// from sunset to sunset and is named after its daylight, so Thursday evening is already Friday.
//
//   islamicDay    sunset    Hijri date, Islamic events, and the night: tahajjud, tarawih
//   calendarDay   midnight  English and Bengali dates, holidays, a fast's date
//   counterDay    setting   zikr, Quran, adhkar, hifz: the only one the person can change
//   prayer date   Fajr      the five prayers (Isha after midnight is still last evening's): core `prayerDate`.
//
// From Fajr to sunset they are all the same date.
//
// Each is one call into `@bustandeen/core`, bound to the phone in `src/platform/coreEnv.ts`. Until a place is
// saved there is no sunset or Fajr, so all are the phone's date, as on the website. No boundary is worked out
// here. The prayer date (`prayerDate`) and the others core names (fast date, night) are called from core
// directly where a tracker needs them.

import { getIslamicDay, getTrackingDay, placeToday } from '@bustandeen/core';

// Binds core to the phone before the first call below (routes may not import src/platform themselves).
import '@/platform/coreEnv';

export const islamicDay = (now: Date): string => getIslamicDay(now);
export const calendarDay = (now: Date): string => placeToday(now);
/** The person's own day setting (`bustandeen_day_start_mode`, Fajr by default), as on the website. */
export const counterDay = (now: Date): string => getTrackingDay(now);

/** The YYYY-MM-DD `delta` days after `day` (calendar arithmetic, no time zone involved). */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

/** Noon of a YYYY-MM-DD on the phone's clock, for writing it out: no time zone can move the day. */
export function noonOf(day: string): Date {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
