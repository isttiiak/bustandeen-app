export type SpecialDayId = 'friday' | 'fast_mon_thu' | 'ayyam_al_bid' | 'islamic_new_year' | 'ashura' | 'shab_e_barat' | 'laylat_qadr' | 'eid_fitr' | 'dhul_hijjah_first10' | 'arafah' | 'eid_adha';
/** Recurring every week or every month (the calendar's "next 30 days" leaves these out). */
export declare const RECURRING_SPECIAL_DAYS: ReadonlySet<SpecialDayId>;
/** Days whose event is the night before (it begins at the previous Maghrib). */
export declare const NIGHT_SPECIAL_DAYS: ReadonlySet<SpecialDayId>;
/**
 * The special days on a day, in this order: weekly, then monthly, then yearly.
 * `hijri` is the day's Hijri date (null when unknown: weekly days only);
 * `weekday` is 0 = Sunday ... 5 = Friday.
 */
export declare function specialDayIds(hijri: {
    month: number;
    day: number;
} | null, weekday: number): SpecialDayId[];
