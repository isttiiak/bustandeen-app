import { type BengaliDate } from './bengaliCalendar.js';
import { type HijriDaySource, type HijriInputs, type HijriYmd, type MoonSightingRecord } from './hijriOffset.js';
export type CalendarKind = 'greg' | 'hijri' | 'bn';
export interface CalendarDay {
    ymd: string;
    /** 0 = Sunday ... 6 = Saturday */
    weekday: number;
    hijri: HijriYmd;
    /** Where the Hijri date comes from (own offset, a country record, Umm al-Qura). */
    hijriSource: HijriDaySource['source'];
    record?: MoonSightingRecord;
    /** Known rather than forecast (HijriDaySource.certain): false for a 30th that no announcement has fixed yet. */
    certain: boolean;
    bengali: BengaliDate;
}
export type DayResolver = (ymd: string) => CalendarDay;
/** One resolver per set of inputs; it remembers each day it built. */
export declare function calendarDays(inputs: HijriInputs): DayResolver;
/** Every day of the month that `anchor` falls in, first to last. */
export declare function monthDays(anchor: string, kind: CalendarKind, day: DayResolver): CalendarDay[];
/** The first day of the month before (-1) or after (+1) the one `anchor` is in. */
export declare function stepMonth(anchor: string, kind: CalendarKind, step: -1 | 1, day: DayResolver): string;
/** Weekdays in grid order for a week starting on `weekStart` (0 = Sunday). */
export declare function weekdayOrder(weekStart: number): number[];
/** Empty cells before the 1st in a grid whose week starts on `weekStart`. */
export declare function leadingBlanks(firstWeekday: number, weekStart: number): number;
export interface CalendarWindow {
    from: string;
    to: string;
}
/**
 * The years the calendar shows and downloads: last year, this year and next
 * year (Istiak, 2026-10-15). Further out, Hijri dates are only Umm al-Qura
 * estimates and no holiday list exists yet.
 */
export declare function calendarWindow(today: string): CalendarWindow;
/** Whether a month overlaps the window (a Hijri month at the edge still counts). */
export declare function monthInWindow(days: readonly CalendarDay[], w: CalendarWindow): boolean;
