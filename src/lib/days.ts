// Every "today" in the app, in one place (CLAUDE.md rule 5). One rule carries the Islamic ones: a day runs
// from sunset to sunset and is named after its daylight, so Thursday evening is already Friday.
//
//   islamicDay    sunset    Hijri date, Islamic events, and the night: tahajjud, tarawih
//   calendarDay   midnight  English and Bengali dates, holidays, a fast's date
//   counterDay    setting   zikr, Quran, adhkar, hifz: the only one the person can change
//   prayer date   Fajr      the five prayers (Isha after midnight is still last evening's). Comes with core.
//
// From Fajr to sunset they are all the same date.
//
// TODO(core): each becomes one call into `@bustandeen/core` (`getIslamicDay`, `placeToday`, `counterDay`,
// `prayerDate`). Until a place is saved there is no sunset or Fajr, so all are the phone's date, as on the
// website. No boundary is worked out here.

/** YYYY-MM-DD of `now` in the phone's time zone. */
function phoneDate(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export const islamicDay = (now: Date): string => phoneDate(now);
export const calendarDay = (now: Date): string => phoneDate(now);
export const counterDay = (now: Date): string => phoneDate(now);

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
