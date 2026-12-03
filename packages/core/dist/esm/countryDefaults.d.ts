/** Same ids as adhan.js `CalculationMethod.*()` (see utils/salatPrefs.ts). */
export type CalcMethodId = 'MoonsightingCommittee' | 'MuslimWorldLeague' | 'Egyptian' | 'Karachi' | 'UmmAlQura' | 'Dubai' | 'NorthAmerica' | 'Kuwait' | 'Qatar' | 'Singapore' | 'Tehran' | 'Turkey';
export type AsrSchool = 'standard' | 'hanafi';
export interface PrayerDefaults {
    method: CalcMethodId;
    asr: AsrSchool;
}
/** What the app used for everyone before this table existed. */
export declare const FALLBACK_PRAYER_DEFAULTS: PrayerDefaults;
/** ISO 3166-1 alpha-2 → defaults. Countries not listed use the fallback. */
export declare const COUNTRY_PRAYER_DEFAULTS: Record<string, PrayerDefaults>;
export declare function prayerDefaultsForCountry(countryCode: string | null | undefined): PrayerDefaults;
export interface TimeAdjustments {
    /** Minutes from Fajr at which sehri ends (negative = before Fajr). Only
     * the end of sehri moves: an earlier Fajr would be the unsafe side for the
     * prayer. */
    sehri?: number;
    /** Minutes added to Maghrib (= iftar) on top of the method's own, through
     * adhan `methodAdjustments`. */
    maghrib?: number;
    /** The country's own Fajr angle, where its authority uses another one than
     * the method (Malaysia: 18°). */
    fajrAngle?: number;
    /** Minutes added to the Fajr prayer time, so it never begins before the
     * official time (only ever later). */
    fajr?: number;
    /** Minutes added to sunrise (the end of Fajr), only ever earlier
     * (negative), so Fajr never ends after the official sunrise. */
    sunrise?: number;
    /** Minutes added to the Dhuhr, Asr and Isha prayer times, only ever
     * later, so none begins before the official time. Asr moves the same for
     * both schools. */
    dhuhr?: number;
    asr?: number;
    isha?: number;
    /** The timetable these minutes were checked against, as the world Ramadan
     * pages name it (English). */
    checkedAgainst: string;
    /** Only iftar was matched (no national timetable for suhoor). */
    iftarOnly?: boolean;
    /** One more line for the world Ramadan pages (English). */
    pageNote?: string;
    /** The method's name on the pages, where the country's own parameters
     * make it another method in effect (Malaysia: JAKIM). */
    methodName?: string;
}
/**
 * Where a country's official timetable runs a little apart from its method,
 * the country default is moved onto it, always to the safe side: sehri never
 * ends later, iftar never comes earlier, a prayer never begins earlier than
 * the official time, sunrise (the end of Fajr) never comes later. Each row is
 * the fewest whole minutes that keep every compared official day on that
 * side.
 *
 * Bangladesh: suhoor ends 3 minutes before Fajr; iftar is 3 minutes after
 * sunset; matched to Islamic Foundation Bangladesh's timetable. That is IF's
 * own rule (sehri ends 3 min before subh sadiq, iftar 3 min after sunset, "as
 * a precaution": Dhaka Tribune, Ramadan 2025). Against IF's Dhaka Ramadan
 * table for 2026 (19 Feb - 20 Mar, dbcnews.tv/ramadan-2026, "source: Islamic
 * Foundation Bangladesh") plain Karachi ended sehri 0-1 min later and put
 * iftar 1-2 min earlier on all 30 days. IF's permanent Dhaka timetable shows
 * the gap about a minute wider from April to August; flat -3/+3 all year
 * stays on the safe side there too (utils/countryDefaults.test.ts). Decision:
 * Istiak, 2026-10-17.
 *
 * Malaysia: JAKIM moved Subuh from 20° to 18° (116th MKI Muzakarah, November
 * 2019); adhan's Singapore method still uses 20°, which put our Fajr prayer
 * 8-12 min before JAKIM's Subuh on every day of 2026. At 18° it is 0-3 min
 * before (JAKIM adds a few minutes of caution), so Fajr +3: never before
 * Subuh. Sehri ends 3 min before that Fajr, at or before JAKIM's Subuh on
 * every day. Iftar: Maghrib was 0-3 min before JAKIM's on 355 days, so
 * Maghrib +3. The other prayers (v5.186.0): JAKIM adds about 2 min of
 * caution (ihtiyat) to every prayer and takes it off syuruk, so the method's
 * Dhuhr was 1-2 min, Asr and Isha 0-3 min before JAKIM's, and sunrise 1-2 min
 * after syuruk. Dhuhr +2, Asr +3 (both schools), Isha +3: never before JAKIM
 * (0-3 min after); sunrise -2: never after syuruk (0-1 min before). Checked
 * against JAKIM e-Solat zone WLY01 (e-solat.gov.my takwimsolat, period=year),
 * all 365 days of 2026 (utils/countryCalibration.test.ts). Decision: Istiak,
 * 2026-10-17.
 *
 * Other countries (audit R0c, read 2026-10-17, approved by Istiak the same
 * day), official days and sources in utils/countryCalibration.test.ts:
 * - TR Diyanet, Istanbul, 366 days: Fajr up to 1 min later, Akşam up to
 *   1 min earlier (outside Ramadan).
 * - SG MUIS, all of 2026: both up to 1 min on the unsafe side.
 * - ID Kemenag, Jakarta, Ramadan 2026: Maghrib 1-2 min earlier.
 * - SA Umm al-Qura (KACST), Makkah + Riyadh, 1448: Fajr up to 1 later,
 *   Maghrib up to 2 earlier.
 * - QA Ministry of Awqaf, 2026: Fajr 0-2 later, Maghrib 1-3 earlier.
 * - AE IACAD Dubai / Awqaf: both 1 min on the unsafe side.
 * - EG Cairo, as printed in the press: Fajr up to 1 later.
 * - MA Ministry of Habous, Rabat, 56 days from January 2025 to November
 *   2026: Morocco's own convention, Fajr at 19° (then 0-1 min after Habous,
 *   so sehri -1) and Maghrib a few minutes after sunset (+4: 0-1 min after).
 * - GB East London Mosque: Maghrib up to 1 earlier. Suhoor stays at the
 *   Moonsighting Committee's Fajr: the UK has no national timetable.
 * Suhoor ends at the official Fajr, not at a printed imsak (Malaysia,
 * Indonesia). Countries not listed were not checked against an official
 * table.
 *
 * The app (utils/prayerTimes.ts) and the static pages (seo/utils/calc.ts)
 * both read this table, so they always show the same minute.
 */
export declare const COUNTRY_TIME_ADJUSTMENTS: Record<string, TimeAdjustments>;
/** The calibration for times computed at a place in `countryCode` with
 * `method`, or null. Only the country's own default method is calibrated:
 * someone who picked another method gets that method's own numbers. */
export declare function countryTimeAdjustments(countryCode: string | null | undefined, method: CalcMethodId): TimeAdjustments | null;
/** The adhan times a calibration moves by whole minutes. */
declare const ADJUSTED_TIMES: readonly ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
/** Adds the calibration (the Fajr angle and the minutes per time) to adhan
 * calculation parameters, in place. Typed structurally so this file stays
 * free of adhan (pure data, see the top). Sehri is not an adhan time: see
 * `sehriEnd`. */
export declare function applyTimeAdjustments<P extends {
    fajrAngle: number;
    methodAdjustments: Partial<Record<(typeof ADJUSTED_TIMES)[number], number>>;
}>(params: P, adjustments: TimeAdjustments | null): P;
/** When sehri ends: Fajr, moved by the country calibration. */
export declare function sehriEnd(fajr: Date, adjustments: TimeAdjustments | null): Date;
export declare function countryFromTimeZone(timeZone: string | null | undefined): string | null;
/** The device's country, from its time zone (no network, no location). */
export declare function deviceCountry(): string | null;
/** Human-readable country names for the suggestion card. */
export declare function countryName(countryCode: string, locale: string): string;
export {};
