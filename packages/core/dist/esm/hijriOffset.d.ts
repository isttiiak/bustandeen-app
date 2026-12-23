export interface MoonSightingRecord {
    id: string;
    country: string;
    hijriYear: number;
    /** 1-12 */
    hijriMonth: number;
    /** YYYY-MM-DD: the 1st of that month in the country */
    startDate: string;
    /** Derived by the server for app builds from before v5.157.0 (the old
     * shift model): the first day of the shift, and the shift (-1..+1). */
    effectiveFrom: string;
    offset: number;
    note: string;
    sourceUrl?: string;
}
export interface HijriYmd {
    year: number;
    month: number;
    day: number;
}
export interface HijriDaySource {
    hijri: HijriYmd;
    /** Days relative to Umm al-Qura of the record in force (the user's own
     * offset when manual); 0 without one. Settings describes it. */
    offset: number;
    source: 'manual' | 'country' | 'none';
    record?: MoonSightingRecord;
    /**
     * Known rather than forecast (core 0.12.0): true for the person's own offset, and for a day the country's
     * announced records fix (inside an announced month, or the days an announced record moves before it). False for
     * Umm al-Qura alone and for a shift carried forward from an older record, which the next announcement can still
     * change: a 30th of Ramaḍān can then show as 1 Shawwāl. A fast is refused as ḥarām only on a certain day.
     */
    certain: boolean;
}
/** Everything the Hijri date depends on besides the day: the user's choice
 * (Automatic or their own offset), the country for Automatic and its records.
 * The website reads them from the device once per render (islamicCalendar.ts
 * readHijriInputs); the calendar builds a month of days from one read. */
export interface HijriInputs {
    manual: boolean;
    userOffset: number;
    country: string | null;
    records: readonly MoonSightingRecord[];
}
/** The user's own offset (Settings): -2 to +2 whole days (-1 to +1 before core 0.13.0); anything else is 0. */
export declare const clampOffset: (n: number) => number;
export declare function addDays(day: string, n: number): string;
export declare function daysBetween(from: string, to: string): number;
/** Umm al-Qura date of a civil day (YYYY-MM-DD). */
export declare function ummAlQura(day: string): HijriYmd;
/** Days from the record's start to Umm al-Qura's 1st of the same month:
 * -1 = the country began a day after Umm al-Qura. null when Umm al-Qura's
 * 1st is more than MAX_RECORD_SHIFT days away (a wrong record: ignored). */
export declare function recordShift(r: Pick<MoonSightingRecord, 'hijriYear' | 'hijriMonth' | 'startDate'>): number | null;
export declare function nextHijriMonth(year: number, month: number): {
    year: number;
    month: number;
};
/**
 * The pure rule (unit-tested): the Hijri date of `day` (YYYY-MM-DD).
 *   - The user's own offset wins: Umm al-Qura shifted by it.
 *   - R = the country's latest record that has started: its month, day n,
 *     for n up to 29, and day 30 when the next month's record starts later.
 *   - Before a record that began late (or early), its shift applies backwards
 *     to the nearest month that can take the extra (or missing) day, so
 *     Umm al-Qura's 1st never shows a day early ("30 Sha'ban", not "1 Ramadan")
 *     and no day repeats (approachRecord).
 *   - Otherwise Umm al-Qura shifted by R's shift (a forecast until the next
 *     announcement), or plain Umm al-Qura before the country's first record.
 */
export declare function resolveHijriDay(input: HijriInputs & {
    day: string;
}): HijriDaySource;
/**
 * The Hijri date of the current ISLAMIC day: it advances at Maghrib at the
 * saved place, not at midnight (getIslamicDay; without a saved place, the
 * phone's date). The website's getHijriToday gives the same date.
 */
export declare function resolveHijriToday(inputs: HijriInputs, now?: Date): HijriDaySource;
