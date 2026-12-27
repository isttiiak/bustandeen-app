import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import { PRAYER_IDS, type PrayerId } from '../types';

// The journey a person set on the website (web `utils/musafir.ts`), read here only for "Auto-mark prayers": which
// prayers may still be joined, and that no Jumu'ah is claimed for a traveller. It is started and ended on the website.

/** The position the traveller chose there: whether two prayers may be joined. The app does not choose (D35). */
export type TripSchool = 'majority' | 'hanafi';

export interface Trip {
  startedAt: string;
  /** The last prayer of `startedAt` prayed at home; the journey counts from the one after it. */
  startAfter?: PrayerId;
  school: TripSchool;
}

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The journey going on, or null (web `getMusafir`). */
export function parseTrip(raw: string | undefined): Trip | null {
  try {
    const p = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    if (!p || p.active !== true || !isDay(p.startedAt)) return null;
    const after = PRAYER_IDS.find((id) => id === p.startAfter);
    return {
      startedAt: p.startedAt,
      ...(after ? { startAfter: after } : {}),
      school: p.school === 'hanafi' ? 'hanafi' : 'majority',
    };
  } catch {
    return null;
  }
}

/** The journey of `uid` as this phone last read it; null also before the account's settings were ever read. */
export function savedTrip(uid: string, store: PrefStore = prefStore): Trip | null {
  if (store.getString(PREF_KEYS.prefsUid) !== uid) return null;
  return parseTrip(store.getString(PREF_KEYS.musafir));
}

/** What a salat read may tell the server about "Auto-mark prayers". */
export interface AutoContext {
  trip: Trip | null;
  /** The settings that decide when a prayer ends (journey, ʿAṣr school, method) were just read. */
  fresh: boolean;
}

/** Is this prayer of this date a travel prayer (web `musafirAppliesTo`)? */
export function tripAppliesTo(trip: Trip | null, date: string, prayer: PrayerId): boolean {
  if (!trip || date < trip.startedAt) return false;
  if (date > trip.startedAt || !trip.startAfter) return true;
  return PRAYER_IDS.indexOf(prayer) > PRAYER_IDS.indexOf(trip.startAfter);
}

/** May the first of two prayers still be prayed in the second's time (web `jamAllowed`)? */
export function mayJoin(trip: Trip | null, date: string, a: PrayerId, b: PrayerId): boolean {
  return (
    trip?.school === 'majority' && tripAppliesTo(trip, date, a) && tripAppliesTo(trip, date, b)
  );
}
