import type { CalendarDay } from './calendarMonth.js';
import { type SpecialDayId } from './specialDays.js';
/** The least a holiday needs: its civil date (YYYY-MM-DD). Clients add names and kind. */
export interface HolidayDate {
    date: string;
}
/** The least a national day needs: its month and day (MM-DD), the same every year. */
export interface NationalDate {
    monthDay: string;
}
/** A country's curated days. A year without a list has no entry, and so no holidays. */
export interface CountryDays<H extends HolidayDate, N extends NationalDate> {
    holidays: readonly {
        year: number;
        holidays: readonly H[];
    }[];
    national: readonly N[];
}
export type CalendarEvent<H extends HolidayDate, N extends NationalDate> = {
    type: 'islamic';
    id: SpecialDayId;
    night: boolean;
    recurring: boolean;
} | {
    type: 'holiday';
    holiday: H;
} | {
    type: 'national';
    day: N;
};
export interface CalendarEventFilters {
    islamic: boolean;
    holidays: boolean;
    national: boolean;
    /** Monday and Thursday fasts (off unless asked for: they mark most weeks twice). */
    monThu?: boolean;
    /** The White Days, 13 to 15 of each Hijri month (on unless turned off). */
    whiteDays?: boolean;
    /** Fridays (off unless asked for: a grid already shades the weekend). */
    fridays?: boolean;
}
/**
 * A day's events, Islamic first (yearly days before the ones that come every
 * month or week), then government holidays, then national days. `local` is the
 * country's curated days; null without a country or when it has none.
 */
export declare function dayEvents<H extends HolidayDate, N extends NationalDate>(day: CalendarDay, filters: CalendarEventFilters, local: CountryDays<H, N> | null): CalendarEvent<H, N>[];
/**
 * Events in the `days` given (e.g. the next 30), without the ones that come
 * every week or month (Ayyam al-Bid); the first ten days of Dhul Hijjah count
 * once, on the 1st.
 */
export declare function upcomingEvents<H extends HolidayDate, N extends NationalDate>(days: readonly CalendarDay[], filters: CalendarEventFilters, local: CountryDays<H, N> | null): {
    day: CalendarDay;
    event: CalendarEvent<H, N>;
}[];
