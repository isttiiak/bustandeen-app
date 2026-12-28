// The saved prayer place and the phone's own city list. A port of the website's `frontend/src/utils/geocode.ts`
// (on-device part, audit PRIV-03); the rules for names and search are in placeSearch.ts.
// Prayer times never come from here: this only finds a NAME and the coordinates of a city.
//
// The index is the website's `placeIndex.generated.json`, copied byte for byte (D32): ~1,480 cities from
// `all-the-cities` (GeoNames, CC BY 4.0), largest city first. Bangladesh's 64 district towns also carry their Bangla name.

import rawIndex from '../../../../assets/data/placeIndex.json';

import countryNames from './countryNames.json';
import type { PlaceRow } from './placeSearch';

/** What `bustandeen_location` holds, the website's exact shape (`StoredLocation`). Core's readSavedPlace reads it. */
export interface StoredPlace {
  latitude: number;
  longitude: number;
  name: string;
}

export const PLACE_INDEX = rawIndex as unknown as readonly PlaceRow[];

/** "23.81, 90.41": the name saved when no city is near enough (or the lookup failed). */
export function coordinatesLabel(lat: number, lon: number): string {
  return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
}

const RAW_COORD_NAME_RE = /^-?\d{1,3}\.\d{1,4}, ?-?\d{1,3}\.\d{1,4}$/;
/** A saved place that never got a city name, so it can be named again later (the website's self-heal). */
export function looksLikeRawCoordinates(name: string): boolean {
  return RAW_COORD_NAME_RE.test(name.trim());
}

/** English names of the index's countries, as the website shows them (`Intl.DisplayNames(['en'])` in the
 *  browser). Hermes on Android has no `Intl.DisplayNames`, so the names are a table made from Node's ICU data;
 *  a test keeps it equal to `Intl.DisplayNames`. An unknown code shows as the code. */
const COUNTRY_NAMES = countryNames as Record<string, string>;
export function countryLabel(code: string, lang: 'en' | 'bn' = 'en'): string {
  // In Bangla only Bangladesh is ever asked for: only its towns have a Bangla name.
  if (lang === 'bn' && code === 'BD') return 'বাংলাদেশ';
  return COUNTRY_NAMES[code] ?? code;
}

/** The stored place from its JSON, or null: the same checks as core's readSavedPlace. */
export function parseStoredPlace(raw: string | null | undefined): StoredPlace | null {
  if (!raw) return null;
  try {
    const loc = JSON.parse(raw) as Partial<StoredPlace> | null;
    if (
      typeof loc?.latitude !== 'number' ||
      typeof loc?.longitude !== 'number' ||
      !Number.isFinite(loc.latitude) ||
      !Number.isFinite(loc.longitude)
    )
      return null;
    return {
      latitude: loc.latitude,
      longitude: loc.longitude,
      name: typeof loc.name === 'string' ? loc.name : '',
    };
  } catch {
    return null;
  }
}
