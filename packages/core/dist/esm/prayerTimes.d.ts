import { type SavedPlace } from './placeClock.js';
import { type CalculationMethodId } from './prayerSettings.js';
export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export interface PrayerTimesResult {
    fajr: Date;
    /** When sehri ends: Fajr, or a few minutes before it where the country's
     * timetable says so (Bangladesh: 3 min, countryDefaults.ts). */
    sehri: Date;
    sunrise: Date;
    dhuhr: Date;
    asr: Date;
    maghrib: Date;
    isha: Date;
    sunset: Date;
}
export interface ForbiddenWindow {
    label: string;
    note: string;
    start: Date;
    end: Date;
}
export interface PrayerInfo {
    id: PrayerKey;
    name: string;
    icon: string;
    isTrackable: boolean;
}
export declare const PRAYER_META: PrayerInfo[];
/** Prayer times of one calendar day (YYYY-MM-DD) AT THE PLACE. */
export declare function calcPrayerTimesForDay(lat: number, lng: number, ymd: string): PrayerTimesResult;
/** Prayer times of the place's calendar day that contains the instant `date`. */
export declare function calcPrayerTimes(lat: number, lng: number, date?: Date): PrayerTimesResult;
/**
 * Today's ʿAṣr under each school with the user's calculation method, so the
 * madhab choice (onboarding, FIQH-01) can show what it changes. `method`
 * lets a picker preview a method before it is saved. Only the
 * shadow factor differs: 1 (Shāfiʿī, Mālikī, Ḥanbalī) vs 2 (Ḥanafī).
 */
export declare function asrBySchool(lat: number, lng: number, date?: Date, method?: CalculationMethodId): {
    standard: Date;
    hanafi: Date;
};
/**
 * Start of the Istiwa' (solar zenith) forbidden window, 10 minutes before
 * Dhuhr. Duha runs until here on every screen (Home and Prayer Times), so the
 * two can never show different end times (v5.160.0).
 */
export declare function getIstiwaStart(times: PrayerTimesResult): Date;
/**
 * Returns the three makrooh (forbidden) prayer windows for the day.
 * 1. Around sunrise: from sunrise until 20 minutes after
 * 2. Solar zenith (istiwa): from 10 minutes before Dhuhr until Dhuhr begins
 * 3. At sunset: the 17 minutes before sunset, until sunset
 */
export declare function getForbiddenWindows(times: PrayerTimesResult): ForbiddenWindow[];
/**
 * A prayer time as people at the saved place read it: on the place's own
 * clock when the phone is set to another zone (see `foreignPlaceZone`; the
 * screens label it "Dhaka time"), else on the phone's clock.
 */
export declare function formatTime(date: Date): string;
/** Translate a salat/nafl id (or English display name, via lookup) through
 * the `salatNames.*` namespace, falling back to the given English text. */
export declare function translateSalatName(idOrName: string, fallback: string, t: (key: string, fallback: string) => string): string;
/** The night: from the ʿIshāʾ that opens it to the Fajr that closes it. */
export interface Night {
    /** The ʿIshāʾ that opened the night. */
    start: Date;
    /** The Fajr that closes it. */
    end: Date;
    /** The Islamic midnight, halfway from `start` to `end`: the end of ʿIshāʾ's preferred time. */
    middle: Date;
    /** Two thirds of the way from `start` to `end`: the start of the last third, the Tahajjud window. */
    lastThirdStart: Date;
}
/**
 * The night at the instant `now`, for `times` (the place's day): before that day's Fajr, the night that is ending
 * (yesterday's ʿIshāʾ to today's Fajr); from Fajr on, and when `now` is left out, tonight's (today's ʿIshāʾ to
 * tomorrow's Fajr). The night is ʿIshāʾ to Fajr: no rule changed here, every screen just reads it from this one place.
 *
 * With the saved `place`, yesterday's ʿIshāʾ and tomorrow's Fajr are the real times of the place's neighbouring days
 * (the day of `times` is the day its Ẓuhr falls on at the place, as in `calcPrayerTimesForDay`). Without a place
 * they are today's ʿIshāʾ - 24 h and today's Fajr + 24 h, the answers core gave before 0.9.0 (released apps still
 * call the functions below without a place). The two differ by how far ʿIshāʾ or Fajr moves in a day: seconds in
 * Dhaka, up to about a minute on a clock-change night, more far north (core CHANGELOG 0.9.0).
 */
export declare function getNight(times: PrayerTimesResult, place?: SavedPlace | null, now?: Date): Night;
export interface NaflWindow {
    id: string;
    name: string;
    icon: string;
    start: Date;
    end: Date;
}
/**
 * Returns the currently active nafl (voluntary) prayer window, if any.
 * Windows (non-overlapping, in daily order):
 *  1. Tahajjud — last third of night until Fajr (`getNight`)
 *  2. Ishraq   — 20–45 min after sunrise
 *  3. Dhuha    — 45 min after sunrise until the Istiwa' window (10 min before Dhuhr)
 *  4. Awabeen  — after Maghrib until Isha
 *
 * `place` (the saved place, optional): the night from the place's real neighbouring days; without it, ±24 h.
 */
export declare function getCurrentNaflWindow(times: PrayerTimesResult, now?: Date, place?: SavedPlace | null): NaflWindow | null;
/** End time of each mandatory prayer period. ʿIshāʾ: its preferred end, the middle of tonight (`getNight`, with the
 * saved `place` when given). */
export declare function getPrayerEndTime(prayer: PrayerKey, times: PrayerTimesResult, place?: SavedPlace | null): Date;
export interface IshaPhase {
    /** True before Islamic midnight: the preferred (ikhtiyārī) time. */
    best: boolean;
    /** Islamic midnight while `best`, else the Fajr that closes ʿIshāʾ. */
    end: Date;
}
/**
 * Where we are inside ʿIshāʾ. Its preferred time runs to the middle of the
 * night (Sahih Muslim 612a/612d, ʿAbdullāh ibn ʿAmr: "the time of ʿIshāʾ is
 * up to the middle of the night"), the midpoint between ʿIshāʾ and the next
 * Fajr (`getNight`, with the saved `place` when given); after that it is still
 * ʿIshāʾ until Fajr. Works on both sides of civil midnight: before today's
 * Fajr the night began with yesterday's ʿIshāʾ.
 */
export declare function getIshaPhase(times: PrayerTimesResult, now: Date, place?: SavedPlace | null): IshaPhase;
export interface MandatoryWidgetData {
    forbiddenWindow: ForbiddenWindow | null;
    currentMandatory: PrayerKey | null;
    currentMandatoryEnd: Date | null;
    /** Set while the current prayer is ʿIshāʾ (see getIshaPhase). */
    ishaBest: boolean | null;
    naflWindow: NaflWindow | null;
    nextMandatory: PrayerKey;
    nextMandatoryTime: Date;
    nextHh: number;
    nextMm: number;
    nextSs: number;
}
/** All data needed by the compact prayer widget on the Home page. `place` (the saved place, optional): the night
 * from the place's real neighbouring days (`getNight`); without it, ±24 h. */
export declare function getMandatoryWidget(times: PrayerTimesResult, now?: Date, place?: SavedPlace | null): MandatoryWidgetData;
/** Returns the current prayer period and the next upcoming prayer. `place` (the saved place, optional): tomorrow's
 * Fajr and last night's ʿIshāʾ from the place's real days (`getNight`); without it, ±24 h. */
export declare function getCurrentAndNextPrayer(times: PrayerTimesResult, now?: Date, place?: SavedPlace | null): {
    current: PrayerKey;
    next: PrayerKey;
    nextTime: Date;
    hh: number;
    mm: number;
    ss: number;
    inForbiddenGap: boolean;
};
