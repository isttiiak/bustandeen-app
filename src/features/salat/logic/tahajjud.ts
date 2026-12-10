import { calcPrayerTimesForDay, nightDate, prayerDate, readSavedPlace } from '@bustandeen/core';

// Tahajjud is kept by night (web `components/salat/tahajjudNight.ts`, v5.203.1; TIME-02, CLAUDE.md rule 5): a
// night is named after the daylight that follows it, so 02:00 on Friday is the night of Friday, not the prayer
// date (Thursday). Every boundary comes from core.

/**
 * Which night the Tahajjud card is for. From Isha until Fajr, on today's view, it is tonight: the night of the
 * coming date, shown beside the still-open Isha. At any other time it is the night of the date on screen, so a
 * night can be marked late. Without a saved place there is no Isha or Fajr to ask, so it is the date on screen.
 */
export function tahajjudNight(
  selectedDate: string,
  isToday: boolean,
  now: Date = new Date()
): { night: string; tonight: boolean } {
  const loc = readSavedPlace();
  if (loc && isToday) {
    // The prayer date runs to the next Fajr, so after its Isha it is still that evening.
    const { isha } = calcPrayerTimesForDay(loc.latitude, loc.longitude, prayerDate(now));
    if (now >= isha) return { night: nightDate(now), tonight: true };
  }
  return { night: selectedDate, tonight: false };
}
