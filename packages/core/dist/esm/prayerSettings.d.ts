import { type CalcMethodId, type PrayerDefaults } from './countryDefaults.js';
/**
 * The one genuine fiqh difference in the daily timetable: ʿAṣr begins when an
 * object's shadow equals its own length plus the noon shadow (Shāfiʿī, Mālikī,
 * Ḥanbalī) or TWICE its length (Ḥanafī). Because Ẓuhr runs until ʿAṣr starts,
 * moving one moves the other — a single setting governs both.
 */
export type AsrMadhab = 'standard' | 'hanafi';
/** The worldwide fallback (adhan's default). The actual default for someone
 * who has not chosen is their country's (see regionPrayerDefaults below). */
export declare const DEFAULT_ASR_MADHAB: AsrMadhab;
export declare const ASR_MADHABS: {
    id: AsrMadhab;
    label: string;
    detail: string;
}[];
export declare function getAsrMadhab(): AsrMadhab;
export declare function setAsrMadhab(m: AsrMadhab): void;
/**
 * Which astronomical convention sets the Fajr/Isha twilight angles — the
 * biggest source of disagreement between prayer-time apps/mosques. Names
 * match adhan.js's `CalculationMethod.*()` factories (the website's utils/prayerTimes.ts
 * reads this and picks the matching one).
 */
export type CalculationMethodId = CalcMethodId;
/** The worldwide fallback; see regionPrayerDefaults for the real default. */
export declare const DEFAULT_CALC_METHOD: CalculationMethodId;
export declare const CALC_METHODS: {
    id: CalculationMethodId;
    label: string;
    detail: string;
}[];
export declare function getCalcMethod(): CalculationMethodId;
export declare function setCalcMethod(m: CalculationMethodId): void;
/** The defaults for someone who has not chosen a method or ʿAṣr school: what
 * most mosques in the saved place's country use, judged from its time zone
 * (placeClock.ts), else from the device's (countryDefaults.ts). Within 500 m of
 * Bangladesh's border they are Bangladesh's, on both sides and on any phone, as
 * its suhoor and iftar minutes are (timetableCountryAt): the minutes only go
 * with its own method (owner, 2026-12-28).
 * A saved choice always wins over this. */
export declare function regionPrayerDefaults(): PrayerDefaults;
/** The saved place's country (from its zone), else the device's: the one the
 * pickers name, and the country for the Automatic Hijri date when the profile
 * has none. A known zone outside the table gives null (the worldwide fallback), never the
 * phone's country: a Dhaka phone with Garissa, Kenya saved gets what the
 * Kenya pages show, not Bangladesh's convention (countryAt below). */
export declare function regionCountry(): string | null;
/** The country of the place at `lat`/`lng`, from its zone; the device's only
 * while the place's zone is unknown (zone map not loaded yet). Picks the
 * national timetable calibration in the website's utils/prayerTimes.ts, so a known zone
 * outside the table never borrows the phone's country. */
export declare function countryAt(lat: number, lng: number): string | null;
/** The country whose timetable minutes (countryTimeAdjustments) and default method and ʿAṣr school apply at a place:
 * its own, but Bangladesh within 500 m of its border, on both sides and on any phone. Which side a place is on is not
 * certain there, and the minutes are the careful answer for a fast: suhoor ends 3 minutes earlier, iftar is 3 minutes
 * later (owner, 2026-12-27; the defaults: 2026-12-28). */
export declare function timetableCountryAt(lat: number, lng: number): string | null;
/**
 * Runs once per device, before the first render (the website: main.tsx).
 *
 * Someone already using prayer times here (a saved location) but who never
 * picked a method or ʿAṣr school has been seeing the old worldwide default.
 * Switching them silently would move ʿAṣr by up to an hour overnight, so
 * their current settings are written down as an explicit choice instead,
 * and, if their country usually does it differently, a one-time card on the
 * Prayer Times page offers the local convention (they decide).
 * New users have no saved location yet, so they simply get the country
 * default from the start.
 */
export declare function migratePrayerDefaultsOnce(): void;
export interface PrayerDefaultsSuggestion {
    countryCode: string;
    suggested: PrayerDefaults;
    current: PrayerDefaults;
}
/** The one-time "your country usually uses…" offer, or null. */
export declare function getPrayerDefaultsSuggestion(): PrayerDefaultsSuggestion | null;
export declare function acceptPrayerDefaultsSuggestion(): void;
export declare function dismissPrayerDefaultsSuggestion(): void;
