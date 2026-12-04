export type DayStartMode = 'fajr' | 'midnight' | 'maghrib';
/** The date the prayers of this moment belong to (see the top of the file). */
export declare function prayerDate(now?: Date): string;
/**
 * The earliest prayer date whose prayers are not over: every date before it may be
 * counted as missed. With a place it is the prayer date. Without one, yesterday stays
 * open until noon on the phone (owner, 2026-11-29: later than any Fajr).
 */
export declare function openPrayerDate(now?: Date): string;
/** The fast of this moment, and its Ramadan day: the civil date at the place. */
export declare function fastDate(now?: Date): string;
/** The night of this moment, named after the fast that follows it: from Maghrib the next
 * date; from midnight to Maghrib today's date, whose night was last night. */
export declare function nightDate(now?: Date): string;
/** The day zikr, Quran, adhkar and hifz are counted under, in the person's mode. */
export declare function counterDay(mode: DayStartMode, now?: Date): string;
/** The first moment of the counter day `day`, and the first moment after it. */
export declare function counterDayRange(mode: DayStartMode, day: string): {
    start: Date;
    end: Date;
};
/**
 * The calendar date (YYYY-MM-DD) whose Hijri date is the current ISLAMIC day:
 * the day after the latest Maghrib at the saved place. Found by instants and
 * named on the place's calendar, so it holds whatever zone the phone is on,
 * and it moves by a calendar day, not 24 h (adding 24 h at a DST change
 * skipped a day: London, the night of 28-29 March). Without a saved location:
 * the phone's date.
 */
export declare function getIslamicDay(now?: Date): string;
