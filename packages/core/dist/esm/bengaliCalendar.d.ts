export interface BengaliDate {
    /** Bangabda year (BS), e.g. 1433 */
    year: number;
    /** 1 = Boishakh ... 12 = Chaitra */
    month: number;
    day: number;
}
/** The Bengali date of a civil day (YYYY-MM-DD). */
export declare function bengaliDate(ymd: string): BengaliDate;
/** Days in a Bengali month (29 to 31). */
export declare function bengaliMonthLength(year: number, month: number): number;
