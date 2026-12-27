/** Whether a place is so close to the border that its side is not certain, and the phone decides the clock. */
export declare function nearBangladeshBorder(lat: number, lng: number): boolean;
/**
 * The map's `zone` for a place, corrected near the border of Bangladesh. `phoneZone` is asked only close to the
 * line. A zone other than Bangladesh's, India's or Myanmar's is returned as it is.
 */
export declare function correctBorderZone(zone: string, lat: number, lng: number, phoneZone: () => string): string;
