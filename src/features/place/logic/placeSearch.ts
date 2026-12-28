// The rules behind the on-device city list: which name a location gets, and which cities a typed name finds. A port of
// the website's `frontend/src/utils/placeSearch.ts` (v5.238.0), same rules and numbers. Pure: no storage, no network.

import { countryLabel } from './places';

/** What a row knows beyond its name: Bangladesh's 64 district towns only. */
interface PlaceExtra {
  /** The name in Bangla. */
  bn: string;
  /** Other spellings people type (Barisal, Chittagong, Maijdee). */
  alt?: string[];
  /** A district town: names a location within TOWN_KM of it. */
  town: 1;
  /** Metro radius in km, where it is not METRO_KM. */
  r?: number;
  /** Added on 2026-12-28: names no location outside Bangladesh. */
  add?: 1;
}

/** [name, ISO country code, lat, lng, extra?], largest city first. */
export type PlaceRow = [string, string, number, number, PlaceExtra?];

/** A place found by a search: coordinates + a short display name. */
interface PlaceResult {
  latitude: number;
  longitude: number;
  /** Always the English name; placeLabel() shows it in Bangla. */
  name: string;
}

export interface PlaceMatch extends PlaceResult {
  /** `exact`: the whole name was typed. `close`: only a similar spelling, so
   * it is offered but never chosen for the person. */
  match: 'exact' | 'part' | 'close';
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

const placeName = (row: PlaceRow) => `${row[0]}, ${countryLabel(row[1])}`;

// ─── A name for a location ──────────────────────────────────────────────────

/** Within METRO_KM the LARGEST city wins: the list includes neighbourhoods
 * (Paltan, Azimpur…) that are technically nearest but are not what anyone
 * calls the place. Within SAME_PLACE_KM the nearest city is the place; up to
 * NEAR_KM it is "Near <city>"; beyond that no city name is honest. */
const METRO_KM = 15;
const SAME_PLACE_KM = 40;
const NEAR_KM = 200;
/** In Bangladesh a district town this close is the place, even inside a larger
 * city's radius: Narayanganj is 14.5 km from Dhaka, and is not Dhaka. */
const TOWN_KM = 5;

/**
 * The name for a location. `country` is the one it lies in, from the zone map
 * (countryAt). In Bangladesh only its own places give the name; elsewhere the
 * towns added for Bangladesh's search are left out, so a place in India keeps
 * the name it always had.
 */
export function nearestPlaceIn(
  rows: readonly PlaceRow[],
  lat: number,
  lon: number,
  country: string | null
): { name: string; km: number } | null {
  const inBd = country === 'BD';
  let best: PlaceRow | null = null;
  let bestKm = Infinity;
  let metro: { row: PlaceRow; km: number } | null = null;
  let town: { row: PlaceRow; km: number } | null = null;
  for (const row of rows) {
    const extra = row[4];
    if (inBd ? row[1] !== 'BD' : extra?.add) continue;
    const km = distanceKm(lat, lon, row[2], row[3]);
    // Rows are largest-first, so the first one inside its radius is the biggest.
    if (!metro && km <= ((inBd && extra?.r) || METRO_KM)) metro = { row, km };
    if (inBd && extra?.town && km <= TOWN_KM && (!town || km < town.km)) town = { row, km };
    if (km < bestKm) {
      bestKm = km;
      best = row;
    }
  }
  const sure = town ?? metro;
  if (sure) return { name: placeName(sure.row), km: sure.km };
  if (!best || bestKm > NEAR_KM) return null;
  return {
    name: bestKm <= SAME_PLACE_KM ? placeName(best) : `Near ${placeName(best)}`,
    km: bestKm,
  };
}

// ─── Search by name ─────────────────────────────────────────────────────────

/** Lower-case, accents stripped ("Rājshāhi" → "rajshahi"). */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u200b-\u200d]/g, '')
    .replace(/[’‘'`]/g, '')
    .toLowerCase()
    .replace(/[,\s-]+/g, ' ')
    .trim();
}

/** Letters that people swap when they write a name as it sounds, made equal:
 * "Laxmipur" and "Lakshmipur", "Kishorgonj" and "Kishoreganj", কুড়ীগ্রাম and
 * কুড়িগ্রাম. Takes and gives normalised text; spaces go too. */
function soundKey(normalized: string): string {
  return (
    normalized
      .replace(/[^\p{L}\p{M}\p{N}]/gu, '')
      .replace(/x/g, 'ks')
      .replace(/chh/g, 'ch')
      .replace(/sh/g, 's')
      .replace(/ph/g, 'f')
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/gonj/g, 'ganj')
      .replace(/z/g, 'j')
      .replace(/v/g, 'b')
      .replace(/([a-z])\1/g, '$1')
      // Bangla: nukta, chandrabindu and hasanta off; long and short vowels, and
      // the letters that sound the same, made one.
      .replace(/[\u09bc\u0981\u09cd]/g, '')
      .replace(/\u09c0/g, '\u09bf')
      .replace(/\u09c2/g, '\u09c1')
      .replace(/ণ/g, 'ন')
      .replace(/[শষ]/g, 'স')
      .replace(/য/g, 'জ')
  );
}

/** Slips (a wrong, missing, extra or swapped letter) between `q` and the
 * closest BEGINNING of `key`: the person may not have finished the word. More than `allowed` reads as Infinity: the
 * phone stops counting there (the website counts on, and then leaves such a name out). */
function slipsToPrefix(q: string, key: string, allowed: number): number {
  let before: number[] = [];
  let prev = Array.from({ length: key.length + 1 }, (_, j) => j);
  let least = 0;
  for (let i = 1; i <= q.length; i++) {
    const row = [i];
    let rowLeast = i;
    for (let j = 1; j <= key.length; j++) {
      const same = q[i - 1] === key[j - 1];
      let v = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && q[i - 1] === key[j - 2] && q[i - 2] === key[j - 1])
        v = Math.min(v, before[j - 2]! + 1);
      row.push(v);
      if (v < rowLeast) rowLeast = v;
    }
    // A swap reaches back two rows, so both must be past the limit.
    if (rowLeast > allowed && least > allowed) return Infinity;
    least = rowLeast;
    before = prev;
    prev = row;
  }
  return least;
}

/** Slips allowed for a query of this many letters: none for a very short one,
 * which would match half the world. */
const slipsAllowed = (length: number) => (length < 4 ? 0 : length < 7 ? 1 : 2);

interface SearchKeys {
  names: string[];
  /** Name + country: "dhaka bangladesh", "ঢাকা বাংলাদেশ". */
  full: string[];
  sounds: string[];
}

const keysOf = new WeakMap<PlaceRow, SearchKeys>();
function searchKeys(row: PlaceRow): SearchKeys {
  let keys = keysOf.get(row);
  if (!keys) {
    const latin = [row[0], ...(row[4]?.alt ?? [])].map(normalizeForSearch);
    const bn = row[4] ? [normalizeForSearch(row[4].bn)] : [];
    const names = [...latin, ...bn];
    keys = {
      names,
      full: [
        ...latin.map((n) => `${n} ${normalizeForSearch(countryLabel(row[1]))}`),
        ...bn.map((n) => `${n} ${normalizeForSearch(countryLabel(row[1], 'bn'))}`),
      ],
      sounds: names.map(soundKey),
    };
    keysOf.set(row, keys);
  }
  return keys;
}

/** Works out the search keys of `rows` a few at a time, so that the first letter typed does not wait for all of them.
 *  Returns how to stop. */
export function prepareSearch(rows: readonly PlaceRow[]): () => void {
  let at = 0;
  let timer = setTimeout(function next() {
    for (const row of rows.slice(at, at + 50)) searchKeys(row);
    at += 50;
    if (at < rows.length) timer = setTimeout(next, 0);
  }, 0);
  return () => clearTimeout(timer);
}

/**
 * Cities for a typed name, best first: the exact name, then names that begin
 * with it, then names that contain it. When no name begins with it, similar
 * spellings follow. Within a group, places of the `home` country come first,
 * then the larger city.
 */
export function searchPlacesIn(
  rows: readonly PlaceRow[],
  query: string,
  { limit = 5, home = null }: { limit?: number; home?: string | null } = {}
): PlaceMatch[] {
  const q = normalizeForSearch(query);
  if (!q) return [];
  const found = (row: PlaceRow, match: PlaceMatch['match']): PlaceMatch => ({
    latitude: row[2],
    longitude: row[3],
    name: placeName(row),
    match,
  });
  const homeFirst = (list: PlaceRow[]) =>
    home ? [...list.filter((r) => r[1] === home), ...list.filter((r) => r[1] !== home)] : list;

  const exact: PlaceRow[] = [];
  const starts: PlaceRow[] = [];
  const contains: PlaceRow[] = [];
  const rest: PlaceRow[] = [];
  for (const row of rows) {
    const { names, full } = searchKeys(row);
    if (names.includes(q) || full.includes(q)) exact.push(row);
    else if (full.some((n) => n.startsWith(q))) starts.push(row);
    else if (full.some((n) => n.includes(q))) contains.push(row);
    else rest.push(row);
  }
  const hits = [
    ...homeFirst(exact).map((r) => found(r, 'exact')),
    ...homeFirst(starts).map((r) => found(r, 'part')),
    ...homeFirst(contains).map((r) => found(r, 'part')),
  ];
  if (exact.length || starts.length) return hits.slice(0, limit);

  // Nothing begins with it: the nearest spellings. "Kurigarm, Bangladesh" too.
  const sound = soundKey(q.replace(/ (bangladesh|বাংলাদেশ)$/, ''));
  const allowed = slipsAllowed(sound.length);
  const close = homeFirst(sound.length >= 3 ? rest : [])
    .map((row) => ({
      row,
      slips: Math.min(...searchKeys(row).sounds.map((key) => slipsToPrefix(sound, key, allowed))),
    }))
    .filter((c) => c.slips <= allowed)
    .sort((a, b) => a.slips - b.slips)
    .map((c) => found(c.row, 'close'));
  return [...hits, ...close].slice(0, limit);
}
