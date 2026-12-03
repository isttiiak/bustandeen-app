/** Loads the zone map once. Safe to call often; resolves even if it fails. */
export declare function loadZoneLookup(): Promise<void>;
/** Test hook: back to the estimate-only state. */
export declare function resetZoneLookupForTests(): void;
/** Minutes east of UTC for an IANA zone at an instant, or null if unknown. */
export declare function zoneOffsetMin(zone: string, at: Date): number | null;
/** The IANA zone of a place, or null while only the estimate is available. */
export declare function placeZone(lat: number, lng: number): string | null;
/** Minutes east of UTC on the place's clock at an instant. */
export declare function placeOffsetMin(lat: number, lng: number, at: Date): number;
/** YYYY-MM-DD on the place's clock at an instant. */
export declare function placeYmd(lat: number, lng: number, at: Date): string;
/** Calendar arithmetic on YYYY-MM-DD (no time zones, no DST). */
export declare function addDaysYmd(ymd: string, n: number): string;
/** 0 = Sunday … 6 = Saturday, for a YYYY-MM-DD. */
export declare function weekdayOfYmd(ymd: string): number;
/** Noon on the phone's clock of a YYYY-MM-DD: a safe Date to read that day back from. */
export declare function ymdNoon(ymd: string): Date;
export declare function deviceYmd(at?: Date): string;
export interface SavedPlace {
    latitude: number;
    longitude: number;
    name?: string;
}
/** The saved prayer-times location, or null. */
export declare function readSavedPlace(): SavedPlace | null;
/** Minutes east of UTC on the saved place's clock (the phone's without one).
 * Sent to the "time of day" charts, which group real moments by hour on the
 * server. Not for day buckets: those keep the phone's offset (v5.159.4). */
export declare function placeClockOffsetMin(at?: Date): number;
/** Noon of a YYYY-MM-DD on the saved place's clock (the phone's without one).
 * Zikr counts are anchored here: with the place offset sent too, the server
 * files them under that day for any phone zone (v5.160.0). */
export declare function placeNoonTs(ymd: string): number;
/** The midnight that begins a YYYY-MM-DD at the saved place (the phone's without one). */
export declare function placeMidnight(ymd: string): Date;
/** Today's calendar date at the saved place (the phone's date without one). */
export declare function placeToday(at?: Date): string;
/**
 * The saved place's zone when its clock differs from the phone's right now,
 * else null. Prayer times are then shown on the place's clock, labelled.
 */
export declare function foreignPlaceZone(at?: Date): string | null;
/** The phone's own IANA zone ('' if the browser cannot tell). */
export declare function deviceZone(): string;
/** "Dhaka" from "Dhaka, Bangladesh", else the zone's city ("Asia/Dhaka"). */
export declare function placeShortName(loc: SavedPlace | null, zone: string | null): string;
/**
 * The phone's clock is on another zone than the saved place (most often a
 * traveller whose location is still home): the card under the Home arch.
 * Null when the zones agree, or when this pair of zones was dismissed.
 */
export declare function zoneMismatch(at?: Date): {
    zone: string;
    key: string;
} | null;
export declare function dismissZoneMismatch(key: string): void;
