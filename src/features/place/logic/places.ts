// Naming a prayer place on the phone: the nearest city for a location fix, and a city search by name. A port of
// the website's `frontend/src/utils/geocode.ts` (on-device part, audit PRIV-03), same rules and same numbers.
// Prayer times never come from here: this only finds a NAME and the coordinates of a city.
//
// The index is the website's `placeIndex.generated.json`, copied byte for byte (D32): ~1,450 cities from
// `all-the-cities` (GeoNames, CC BY 4.0), rows `[name, ISO country code, lat, lng]`, largest city first.

import rawIndex from '../../../../assets/data/placeIndex.json';

import countryNames from './countryNames.json';

/** What `bustandeen_location` holds, the website's exact shape (`StoredLocation`). Core's readSavedPlace reads it. */
export interface StoredPlace {
  latitude: number;
  longitude: number;
  name: string;
}

/** [name, ISO country code, lat, lng] */
export type PlaceRow = [string, string, number, number];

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

/** Great-circle distance in km. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** English names of the index's countries, as the website shows them (`Intl.DisplayNames(['en'])` in the
 *  browser). Hermes on Android has no `Intl.DisplayNames`, so the names are a table made from Node's ICU data;
 *  a test keeps it equal to `Intl.DisplayNames`. An unknown code shows as the code. */
const COUNTRY_NAMES = countryNames as Record<string, string>;
export function countryLabel(code: string): string {
  return COUNTRY_NAMES[code] ?? code;
}

const placeName = (row: PlaceRow) => `${row[0]}, ${countryLabel(row[1])}`;

/** Within METRO_KM the LARGEST city wins (the list has neighbourhoods nobody calls the place). Within
 *  SAME_PLACE_KM the nearest city is the place; up to NEAR_KM it is "Near <city>"; beyond that no name. */
const METRO_KM = 15;
const SAME_PLACE_KM = 40;
const NEAR_KM = 200;

export function nearestPlaceIn(
  rows: readonly PlaceRow[],
  lat: number,
  lon: number
): { name: string; km: number } | null {
  let best: PlaceRow | null = null;
  let bestKm = Infinity;
  let largestInMetro: { row: PlaceRow; km: number } | null = null;
  for (const row of rows) {
    const km = distanceKm(lat, lon, row[2], row[3]);
    // Rows are largest-first, so the first one inside the metro radius is the biggest.
    if (km <= METRO_KM && !largestInMetro) largestInMetro = { row, km };
    if (km < bestKm) {
      bestKm = km;
      best = row;
    }
  }
  if (largestInMetro) return { name: placeName(largestInMetro.row), km: largestInMetro.km };
  if (!best || bestKm > NEAR_KM) return null;
  return {
    name: bestKm <= SAME_PLACE_KM ? placeName(best) : `Near ${placeName(best)}`,
    km: bestKm,
  };
}

/** Lower-case, accents stripped ("Rājshāhi" -> "rajshahi"). */
export function normalizeForSearch(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`]/g, '').toLowerCase().trim();
}

export function searchPlacesIn(rows: readonly PlaceRow[], query: string, limit = 5): StoredPlace[] {
  // "Dhaka, Bangladesh" and "dhaka bangladesh" both match "dhaka bangladesh".
  const q = normalizeForSearch(query).replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!q) return [];
  const starts: PlaceRow[] = [];
  const contains: PlaceRow[] = [];
  for (const row of rows) {
    const name = normalizeForSearch(row[0]);
    const full = `${name} ${normalizeForSearch(countryLabel(row[1]))}`;
    if (name.startsWith(q) || full.startsWith(q)) starts.push(row);
    else if (name.includes(q) || full.includes(q)) contains.push(row);
  }
  return [...starts, ...contains]
    .slice(0, limit)
    .map((row) => ({ latitude: row[2], longitude: row[3], name: placeName(row) }));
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
