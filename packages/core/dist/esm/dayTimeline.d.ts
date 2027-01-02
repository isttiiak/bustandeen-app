import { type SavedPlace } from './placeClock.js';
import { type PrayerTimesResult } from './prayerTimes.js';
export type DayTimelinePrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type DayTimelineForbiddenId = 'forbidden-sunrise' | 'forbidden-zenith' | 'forbidden-sunset';
export type DayTimelineNaflId = 'ishraq-duha' | 'awwabin' | 'tahajjud';
export type DayTimelineEventId = 'sunset';
export type DayTimelineId = DayTimelinePrayerId | DayTimelineForbiddenId | DayTimelineNaflId | DayTimelineEventId;
export interface DayTimelinePrayer {
    kind: 'prayer';
    id: DayTimelinePrayerId;
    time: Date;
    /** ʿIshāʾ: the middle of the night (halfway from sunset to the Fajr that closes it), or that Fajr when ʿIshāʾ
     * begins after the middle (far north in summer). */
    endTime: Date;
    /** ʿIshāʾ only, and only before Fajr: the window's final end, that Fajr. */
    finalEndTime?: Date;
}
export interface DayTimelineEvent {
    kind: 'event';
    id: DayTimelineEventId;
    time: Date;
}
export interface DayTimelineForbidden {
    kind: 'forbidden';
    id: DayTimelineForbiddenId;
    start: Date;
    end: Date;
}
export interface DayTimelineNafl {
    kind: 'nafl';
    id: DayTimelineNaflId;
    start: Date;
    end: Date;
}
export type DayTimelineEntry = DayTimelinePrayer | DayTimelineEvent | DayTimelineForbidden | DayTimelineNafl;
/**
 * The day timeline for `times` (the saved place's day) at the instant `now`.
 *
 * - Ishrāq/Ḍuḥā: from the end of the sunrise window (sunrise + 20 min) to the start of the Istiwāʾ window.
 * - Forbidden windows: exactly `getForbiddenWindows` (sunrise to +20 min, 10 min before Ẓuhr to Ẓuhr, the 17 min
 *   before sunset), so Home and this timeline cannot drift apart.
 * - Awwābīn: Maghrib to ʿIshāʾ.
 * - The night is `getNight` (the one helper Home uses too): before Fajr the night that is ending, from yesterday's
 *   ʿIshāʾ at the place to today's Fajr, with ʿIshāʾ's `finalEndTime` that Fajr; after Fajr tonight's, from today's
 *   ʿIshāʾ to tomorrow's Fajr at the place. Without a place it is tonight's night with tomorrow's Fajr taken as
 *   today's + 24 h, as before 0.9.0.
 * - Tahajjud: the last third of that night, counted from sunset, but never before ʿIshāʾ. ʿIshāʾ's `endTime`: the
 *   middle of that night.
 *
 * Entries are sorted by start (prayers and events by their time); equal times keep the order above.
 */
export declare function dayTimeline(times: PrayerTimesResult, place: SavedPlace | null, now: Date): DayTimelineEntry[];
