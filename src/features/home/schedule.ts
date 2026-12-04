// Home's day at the saved place, all from @bustandeen/core (no prayer time or window is worked out here): the
// times, the forbidden windows, the current / next prayer and the fast's times, as the website's Home reads
// them (`components/home/useHomeData.ts`, `HomePrayerHero.tsx`, `QuickSections.tsx`).
//
// The days, by kind (CLAUDE.md rule 5): the widget uses the place's calendar day that contains `now` (as the
// website: `calcPrayerTimes(lat, lng, now)`); the five prayers on the timeline use the PRAYER DATE (Isha after
// midnight is still last evening's: the website's `prayerDateTimes`); suhoor and iftar use the FAST DATE.
//
// The arc and the timeline place prayers by "minutes" on the clock the times are shown on: the place's when the
// phone is on another zone (`foreignPlaceZone`), else the phone's, counted from the midnight that begins the
// prayer date. Isha after midnight is then past 1440. Only the drawing uses minutes; every time shown and
// every countdown comes from the core Dates.

import {
  calcPrayerTimes,
  calcPrayerTimesForDay,
  fastDate,
  foreignPlaceZone,
  getForbiddenWindows,
  getMandatoryWidget,
  placeOffsetMin,
  prayerDate,
  type MandatoryWidgetData,
  type PrayerTimesResult,
} from '@bustandeen/core';

export type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

/** i18n key of each prayer's name (website keys, so the wording matches the website). */
export const PRAYER_KEY: Record<PrayerId, string> = {
  fajr: 'prayerTimes.fajr',
  sunrise: 'salatNames.sunrise',
  dhuhr: 'prayerTimes.dhuhr',
  asr: 'prayerTimes.asr',
  maghrib: 'prayerTimes.maghrib',
  isha: 'prayerTimes.isha',
};

const ORDER: readonly PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export interface DayPrayer {
  id: PrayerId;
  at: Date;
  /** Minutes after the midnight that begins the prayer date, on the display clock (drawing only). */
  minutes: number;
  /** Sunrise is shown but is not a prayer to log. */
  tracked: boolean;
}

/** In core's order: around sunrise, solar zenith (istiwa), at sunset. */
export type ForbiddenReason = 'sunrise' | 'zenith' | 'sunset';
const FORBIDDEN_REASONS: readonly ForbiddenReason[] = ['sunrise', 'zenith', 'sunset'];

export interface HomeDay {
  /** The place's calendar day that contains `now`: what the widget reads (website: calcPrayerTimes). */
  times: PrayerTimesResult;
  /** The prayer date's times: the five on the timeline, the arc and the sheets. */
  timelineTimes: PrayerTimesResult;
  /** The fast date's times: suhoor ends at `sehri`, iftar at `maghrib`. */
  fastTimes: PrayerTimesResult;
  widget: MandatoryWidgetData;
  prayers: DayPrayer[];
  /** The prayer date's forbidden windows, in minutes, for the arc. */
  forbidden: { start: number; end: number; reason: ForbiddenReason }[];
  nowMinutes: number;
  /** Any moment as minutes on the same scale as `prayers` (drawing only). */
  toMinutes: (at: Date) => number;
  /** The place's zone when its clock is not the phone's (times are then on the place's clock), else null. */
  placeClockZone: string | null;
}

/** Which of core's three windows this is. */
export function forbiddenReason(
  times: PrayerTimesResult,
  window: { start: Date }
): ForbiddenReason | null {
  const i = getForbiddenWindows(times).findIndex(
    (w) => w.start.getTime() === window.start.getTime()
  );
  return i >= 0 ? (FORBIDDEN_REASONS[i] ?? null) : null;
}

export function buildHomeDay(lat: number, lng: number, now: Date): HomeDay {
  const times = calcPrayerTimes(lat, lng, now);
  const timelineTimes = calcPrayerTimesForDay(lat, lng, prayerDate(now));
  const fastTimes = calcPrayerTimesForDay(lat, lng, fastDate(now));
  // The saved place gives core the real night (core 0.9.0 `getNight`), so Home's Tahajjud window and ʿIshāʾ's
  // preferred end equal the Prayer Times page's.
  const widget = getMandatoryWidget(times, now, { latitude: lat, longitude: lng });
  const placeClockZone = foreignPlaceZone(now);

  const offsetMin = placeClockZone ? placeOffsetMin(lat, lng, now) : -now.getTimezoneOffset();
  const [y = 1970, m = 1, d = 1] = prayerDate(now).split('-').map(Number);
  const dayStart = Date.UTC(y, m - 1, d) - offsetMin * 60000;
  const minutes = (at: Date) => (at.getTime() - dayStart) / 60000;

  return {
    times,
    timelineTimes,
    fastTimes,
    widget,
    prayers: ORDER.map((id) => ({
      id,
      at: timelineTimes[id],
      minutes: minutes(timelineTimes[id]),
      tracked: id !== 'sunrise',
    })),
    forbidden: getForbiddenWindows(timelineTimes).map((w, i) => ({
      start: minutes(w.start),
      end: minutes(w.end),
      reason: FORBIDDEN_REASONS[i] ?? 'sunrise',
    })),
    nowMinutes: minutes(now),
    toMinutes: minutes,
    placeClockZone,
  };
}

/** When the current prayer began: core's own start for the prayer date or the place's day, the latest not after
 *  `now`. Only when neither has begun (Maghrib before last night's ʿIshāʾ, far north) yesterday's is estimated. */
export function currentStart(day: HomeDay, id: PrayerId, now: Date): Date | null {
  const t = now.getTime();
  const core = [day.timelineTimes[id], day.times[id]].map((d) => d.getTime()).filter((s) => s <= t);
  if (core.length) return new Date(Math.max(...core));
  const guess = day.times[id].getTime() - 864e5;
  return guess <= t ? new Date(guess) : null;
}

/** The listed row that IS core's next prayer: same instant, not just the same name. After ʿIshāʾ begins (and
 *  after midnight, when the list is still last evening's prayer date) the next Fajr is tomorrow's, which the list
 *  does not show, so no row is the next one. Within a minute, as the website compares widget times. */
export function nextRowId(day: HomeDay): PrayerId | null {
  const next = day.widget.nextMandatoryTime.getTime();
  return day.prayers.find((p) => Math.abs(p.at.getTime() - next) < 60_000)?.id ?? null;
}

export type FastingMark = { kind: 'suhoor' | 'iftar'; at: Date; msLeft: number };

/** Suhoor ends at core's `sehri` of the fast date, the fast ends at its Maghrib; nothing after Maghrib. */
export function fastingMark(day: HomeDay, now: Date): FastingMark | null {
  const t = now.getTime();
  const { sehri, maghrib } = day.fastTimes;
  if (t < sehri.getTime()) return { kind: 'suhoor', at: sehri, msLeft: sehri.getTime() - t };
  if (t < maghrib.getTime()) return { kind: 'iftar', at: maghrib, msLeft: maghrib.getTime() - t };
  return null;
}

/** HH:MM:SS for a countdown. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}
