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
 * 3. After Asr: from Asr until Maghrib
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
 *  1. Tahajjud — last third of night until Fajr
 *  2. Ishraq   — 20–45 min after sunrise
 *  3. Dhuha    — 45 min after sunrise until the Istiwa' window (10 min before Dhuhr)
 *  4. Awabeen  — after Maghrib until Isha
 */
export declare function getCurrentNaflWindow(times: PrayerTimesResult, now?: Date): NaflWindow | null;
/** End time of each mandatory prayer period */
export declare function getPrayerEndTime(prayer: PrayerKey, times: PrayerTimesResult): Date;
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
 * Fajr, as `getPrayerEndTime('isha')` computes it; after that it is still
 * ʿIshāʾ until Fajr. Works on both sides of civil midnight: before today's
 * Fajr the night began with yesterday's ʿIshāʾ.
 */
export declare function getIshaPhase(times: PrayerTimesResult, now: Date): IshaPhase;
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
/** All data needed by the compact prayer widget on the Home page */
export declare function getMandatoryWidget(times: PrayerTimesResult, now?: Date): MandatoryWidgetData;
/** Returns the current prayer period and the next upcoming prayer */
export declare function getCurrentAndNextPrayer(times: PrayerTimesResult, now?: Date): {
    current: PrayerKey;
    next: PrayerKey;
    nextTime: Date;
    hh: number;
    mm: number;
    ss: number;
    inForbiddenGap: boolean;
};
