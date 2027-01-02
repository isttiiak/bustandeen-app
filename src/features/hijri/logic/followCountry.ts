import {
  countryCodeFromName,
  countryFromTimeZone,
  placeZone,
  readSavedPlace,
} from '@bustandeen/core';

import { PREF_KEYS, type PrefStore } from '@/lib/prefs';

// Which country Automatic follows when the saved place is not in the profile's country (G5, D72). The profile may name the
// person's home and the place where they are now, and Muslims differ on which of the two to follow: the app asks once for
// each pair and keeps the answer on this phone. Until then it is the profile's, as on the website.

export type Follow = 'profile' | 'place';

export interface TwoCountries {
  /** ISO codes, never the same. */
  profile: string;
  place: string;
  /** What the person chose for these two; null while they have not been asked or not answered. */
  follow: Follow | null;
}

const keyOf = (profile: string, place: string) => `${profile}-${place}`;

/** The answers so far, by pair ("BD-GB"); only well-formed ones. */
function readFollows(store: PrefStore): Record<string, Follow> {
  try {
    const parsed: unknown = JSON.parse(store.getString(PREF_KEYS.hijriFollow) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (e): e is [string, Follow] => e[1] === 'profile' || e[1] === 'place'
      )
    );
  } catch {
    return {};
  }
}

/** All answers with one more, as they are stored. */
export const withFollow = (
  store: PrefStore,
  { profile, place }: TwoCountries,
  follow: Follow
): string => JSON.stringify({ ...readFollows(store), [keyOf(profile, place)]: follow });

/** The two countries, when they differ. Null without a country in the profile, without a saved place, while the map of the
 *  zones has not loaded (`unknown` then) and where the zone names no country. */
export function twoCountries(
  store: PrefStore,
  profileCountry: string | undefined
): TwoCountries | null | 'unknown' {
  const profile = countryCodeFromName(profileCountry);
  const saved = readSavedPlace();
  if (!profile || !saved) return null;
  const zone = placeZone(saved.latitude, saved.longitude);
  // Only who once chose a place's country has to wait for the map: everyone else follows the profile either way.
  const follows = readFollows(store);
  if (!zone) {
    const chose = Object.entries(follows).some(
      ([pair, follow]) => follow === 'place' && pair.startsWith(`${profile}-`)
    );
    return chose ? 'unknown' : null;
  }
  const place = countryFromTimeZone(zone);
  if (!place || place === profile) return null;
  return { profile, place, follow: follows[keyOf(profile, place)] ?? null };
}
