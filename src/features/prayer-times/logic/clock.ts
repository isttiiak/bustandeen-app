// The live clock card's state (website `LiveClockCard.tsx`), all from core: the current and next prayer, the
// current prayer's own end, the next fast's suhoor and iftar, and an open forbidden or nafl window.

import type { Lang } from '@/lib/i18n';
import {
  addDaysYmd,
  calcPrayerTimesForDay,
  getCurrentAndNextPrayer,
  getPrayerEndTime,
  placeYmd,
  PRAYER_META,
  type DayTimelineEntry,
  type DayTimelineForbidden,
  type DayTimelineNafl,
  type PrayerKey,
  type PrayerTimesResult,
  type SavedPlace,
} from '@bustandeen/core';

export interface ClockState {
  current: PrayerKey;
  next: PrayerKey;
  nextTime: Date;
  /** False in the sunset forbidden window: Asr is over and Maghrib has not begun ("After: Asr"). */
  currentTrackable: boolean;
  /** The current prayer's own end, or null when it has none to count down to. */
  currentEnd: Date | null;
  forbidden: DayTimelineForbidden | null;
  nafl: DayTimelineNafl | null;
}

export function clockState(
  times: PrayerTimesResult,
  entries: readonly DayTimelineEntry[],
  place: SavedPlace | null,
  now: Date
): ClockState {
  const info = getCurrentAndNextPrayer(times, now, place);
  const meta = PRAYER_META.find((p) => p.id === info.current);
  const currentTrackable = !!meta?.isTrackable && !info.inForbiddenGap;
  // Before Fajr we are in last night's ʿIshāʾ, which ends at today's Fajr, not at tonight's Islamic midnight.
  // Maghrib before Fajr (far north in summer) ends at last night's ʿIshāʾ, the next prayer.
  const currentEnd = !currentTrackable
    ? null
    : info.current === 'isha' && now < times.fajr
      ? times.fajr
      : info.current === 'maghrib' && now < times.fajr
        ? info.nextTime
        : getPrayerEndTime(info.current, times, place);
  const forbidden =
    entries.find(
      (e): e is DayTimelineForbidden => e.kind === 'forbidden' && now >= e.start && now < e.end
    ) ?? null;
  const nafl =
    entries.find((e): e is DayTimelineNafl => e.kind === 'nafl' && now >= e.start && now < e.end) ??
    null;
  return {
    current: info.current,
    next: info.next,
    nextTime: info.nextTime,
    currentTrackable,
    currentEnd,
    forbidden,
    nafl,
  };
}

/** How much of the current prayer's time has passed, 0 to 1; null when there is nothing to measure: between two prayers, or
 *  before Fajr, when it began on the evening before. */
export function spentShare(state: ClockState, times: PrayerTimesResult, now: Date): number | null {
  if (!state.currentTrackable || !state.currentEnd) return null;
  const from = +times[state.current];
  const to = +state.currentEnd;
  return +now >= from && to > from ? Math.min(1, (+now - from) / (to - from)) : null;
}

export interface NextFast {
  /** True after Maghrib: the times are tomorrow's. */
  tomorrow: boolean;
  sehri: Date;
  iftar: Date;
}

/** Suhoor and iftar of the next fast: today's until Maghrib, then tomorrow's at the place (core's `sehri`, never
 *  the bare Fajr). Null where core has no times for tomorrow (polar day). */
export function nextFast(
  times: PrayerTimesResult,
  place: SavedPlace | null,
  afterMaghrib: boolean
): NextFast | null {
  if (!afterMaghrib || !place) return { tomorrow: false, sehri: times.sehri, iftar: times.maghrib };
  try {
    const { latitude: lat, longitude: lng } = place;
    const next = calcPrayerTimesForDay(lat, lng, addDaysYmd(placeYmd(lat, lng, times.dhuhr), 1));
    return { tomorrow: true, sehri: next.sehri, iftar: next.maghrib };
  } catch {
    return null;
  }
}

/** "1h 05m 09s", as the website's Prayer Times page counts down. In Bangla "01:05:09", as on Home: h, m and s are English. */
export function formatCountdown(ms: number, lang: Lang): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (v: number) => String(v).padStart(2, '0');
  if (lang === 'bn') return `${two(h)}:${two(m)}:${two(s)}`;
  return `${h > 0 ? `${h}h ` : ''}${two(m)}m ${two(s)}s`;
}
