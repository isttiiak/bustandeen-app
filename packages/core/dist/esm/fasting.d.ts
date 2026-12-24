import { type HijriInputs, type HijriYmd } from './hijriOffset.js';
export type HaramFastId = 'eid_fitr' | 'eid_adha' | 'tashriq';
export type RecommendedFastId = 'arafah' | 'ashura' | 'ayyam_bid' | 'dhul_hijjah' | 'shawwal_six' | 'muharram' | 'shaban' | 'mon_thu';
export type FastCautionId = 'day_of_doubt' | 'friday_alone' | 'saturday_alone';
export interface FastingDay {
    /** `haram`: no fast may be logged. `ramadan`: the Ramadan tracker logs it. */
    level: 'haram' | 'ramadan' | 'normal';
    haram: HaramFastId | null;
    /** Sunnah fasts of this day, most specific first; `mon_thu` last. Empty on a ḥarām or Ramaḍān day. */
    recommended: RecommendedFastId[];
    /** Disliked-alone conditions to confirm at log time, day of doubt first. Empty on a ḥarām or Ramaḍān day. */
    cautions: FastCautionId[];
}
/** The ḥarām fast of a Hijri day, or null: 1 Shawwāl, 10 Dhul Ḥijjah, 11 to 13 Dhul Ḥijjah. */
export declare function haramFast(hijri: {
    month: number;
    day: number;
}): HaramFastId | null;
/**
 * The ḥarām days (YYYY-MM-DD) that the country's own announcements fix, oldest first: 1 Shawwāl of an announced
 * Shawwāl, 10 to 13 Dhul Ḥijjah of an announced Dhul Ḥijjah. A fast logged on one before the announcement does not
 * count. Empty for the person's own offset: it is set for now and says nothing about a past year's Eid.
 */
export declare function announcedHaramDays(inputs: HijriInputs): string[];
/**
 * Which fasting day it is. `hijri`: the day's Hijri date as the person's own settings give it (null when unknown:
 * the weekday rules only); `weekday`: 0 = Sunday ... 5 = Friday, 6 = Saturday.
 */
export declare function fastingDay(hijri: {
    month: number;
    day: number;
} | null, weekday: number): FastingDay;
export interface RamadanDay {
    /** YYYY-MM-DD, the fast's date */
    date: string;
    /** 1 to 30 */
    dayNumber: number;
    isOdd: boolean;
    isLastTen: boolean;
}
export interface RamadanWindow {
    /** Today is inside Ramaḍān. */
    active: boolean;
    /** Today's Ramaḍān day number, only when active. */
    todayNumber: number | null;
    /** Every day of the current or next Ramaḍān (29 or 30). */
    days: RamadanDay[];
    /** Days until 1 Ramaḍān (0 when active). */
    daysUntil: number;
    /** The Hijri year of that Ramaḍān. */
    hijriYear: number | null;
}
/**
 * The current Ramaḍān, or the next one. `today`: the fast date (core `fastDate`); `hijriOf`: the Hijri date of a
 * date with the person's own settings (null when unknown), for example
 * `(day) => resolveHijriDay({ ...inputs, day }).hijri`. Scans at most about 400 days.
 */
export declare function ramadanWindow(today: string, hijriOf: (day: string) => HijriYmd | null): RamadanWindow;
