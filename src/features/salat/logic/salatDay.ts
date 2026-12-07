import {
  calcPrayerTimesForDay,
  getDayStartMode,
  openPrayerDate,
  prayerDate,
  readSavedPlace,
  type PrayerTimesResult,
} from '@bustandeen/core';

// Which days the salat reads and writes send (the website's `utils/salatDay.ts`, v5.197.1; TIME-02). Prayers
// are stored by prayer date whatever the day setting says (CLAUDE.md rule 5): Isha prayed at 1 AM belongs to
// the evening before. Every boundary comes from core; nothing is worked out here.

/** The salat row of this moment: what "today" means for prayers. */
export function salatToday(now: Date = new Date()): string {
  return prayerDate(now);
}

/** The earliest salat row still open: only rows before it can be missed. */
export function salatOpenDay(now: Date = new Date()): string {
  return openPrayerDate(now);
}

/** The times of the prayer date at the saved place (before Fajr: last evening's). Null without a place. */
export function prayerDateTimes(now: Date = new Date()): PrayerTimesResult | null {
  const place = readSavedPlace();
  if (!place) return null;
  try {
    return calcPrayerTimesForDay(place.latitude, place.longitude, salatToday(now));
  } catch {
    return null;
  }
}

/** How many of the prayer date's five have begun at the place; null when not known (no place, or a sun
 *  that does not set). A new person owes none of those (owner, 2026-11-30). */
export function prayersDue(now: Date = new Date()): number | null {
  const t = prayerDateTimes(now);
  if (!t) return null;
  const begins = [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha];
  if (begins.some((d) => Number.isNaN(d.getTime()))) return null;
  return begins.filter((d) => d <= now).length;
}

export type SalatQuery = Record<string, string>;

/** `begun` and, in the Hijri (maghrib) day, `prayerDates=1`: this app stores prayers by prayer date, so the
 *  server marks the switch of someone with old rows. */
function personParams(now: Date): SalatQuery {
  return {
    begun: String(prayersDue(now) ?? 'none'),
    ...(getDayStartMode() === 'maghrib' ? { prayerDates: '1' } : {}),
  };
}

/** The day parameters of every salat read that runs the missed-prayer sweep. Computed when the request is
 *  sent, never stored with a queued write (doc 04 section 5). */
export function salatDayQuery(now: Date = new Date()): SalatQuery {
  const today = salatToday(now);
  const openDay = salatOpenDay(now);
  return { today, ...(openDay === today ? {} : { openDay }), ...personParams(now) };
}

/** A salat statistics window: its cache key and parameters. It ends on `until` (a past month) or today, and
 *  stops counting misses at the earliest day still open. */
export function salatWindow(
  today: string = salatToday(),
  until?: string,
  now: Date = new Date()
): { key: unknown[]; query: SalatQuery } {
  const openDay = salatOpenDay(now);
  const open = openDay < today ? openDay : null;
  return {
    key: [today, ...(until ? [until] : []), ...(open ? [{ open }] : [])],
    query: {
      today,
      ...(until ? { until } : {}),
      ...(open ? { openDay: open } : {}),
      ...personParams(now),
    },
  };
}
