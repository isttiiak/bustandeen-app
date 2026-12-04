import { type DayStartMode } from './dayModel.js';
export type { DayStartMode };
export declare function getDayStartMode(): DayStartMode;
/** Persists the mode locally (mirrors the server value — on the website, App.tsx's
 * sync on sign-in and Settings.tsx's PATCH on change). */
export declare function setDayStartModeLocal(mode: DayStartMode): void;
/** Local Fajr time for the civil date of `date`, or null without a location. */
export declare function getFajrTime(date?: Date): Date | null;
/** Local Maghrib time for the civil date of `date`, or null without a location. */
export declare function getMaghribTime(date?: Date): Date | null;
/**
 * The current tracking day as YYYY-MM-DD, per the user's dayStartMode:
 * - 'midnight' → the calendar date at the saved place.
 * - 'fajr'     → the place's day of the latest Fajr that has begun: before
 *                today's Fajr it is still yesterday's tracking day.
 * - 'maghrib'  → the Islamic day: from Maghrib the next date.
 * Without a saved location there is no place: the phone's civil date.
 */
export declare function getTrackingDay(now?: Date): string;
/**
 * A timestamp safely INSIDE the current tracking day for server-side day
 * bucketing (12:00 of the tracking day on the saved place's clock). Zikr
 * flushes anchor increments with this so a 1 AM tap lands in the closing
 * day's bucket, not the next civil day's.
 */
export declare function getTrackingDayMiddayTs(now?: Date): number;
/** The tracking day `daysBack` days before the current one (0 = today). */
export declare function getTrackingDayDaysBack(daysBack: number, now?: Date): string;
/**
 * Midday of the tracking day `daysBack` days before the current one (0 =
 * today). "Log missed counts" anchors backfills here AND labels them from it:
 * deriving the label from the civil date showed the wrong day whenever the two
 * differ (before Fajr, or from Maghrib in 'maghrib' mode).
 */
export declare function getTrackingDayMiddayTsDaysBack(daysBack: number, now?: Date): number;
export declare function isNewTrackingDay(lastDateString: string | null): boolean;
