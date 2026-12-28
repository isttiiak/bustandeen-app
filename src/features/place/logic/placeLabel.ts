// A saved place in the app's language, a port of the website's `frontend/src/utils/placeLabel.ts`. What is saved is always
// the English name ("Kurigram, Bangladesh"): switching the language never rewrites it, and places saved under an older
// name ("Barisāl, Bangladesh") get their Bangla name too. Only Bangladesh's district towns have one.

import { placeShortName } from '@bustandeen/core';

import type { Lang } from '@/features/settings/langStore';

import bdNames from '../../../../assets/data/bdPlaceNames.json';

import { bnOf } from './bnCase';
import type { StoredPlace } from './places';

const BD_NAMES = new Map(Object.entries(bdNames as Record<string, string>));
const SAVED_NAME = /^(Near )?(.+), Bangladesh$/;

/** "Kurigram, Bangladesh" → "কুড়িগ্রাম, বাংলাদেশ" in Bangla. */
export function placeLabel(name: string, lang: Lang): string {
  if (lang !== 'bn') return name;
  const saved = SAVED_NAME.exec(name);
  const bn = saved && BD_NAMES.get(saved[2]!);
  if (!bn) return name;
  return saved[1] ? `${bnOf(bn)} কাছে, বাংলাদেশ` : `${bn}, বাংলাদেশ`;
}

/** Core's placeShortName ("Kurigram") in the app's language. */
export function placeShortLabel(
  place: StoredPlace | null,
  zone: string | null,
  lang: Lang
): string {
  return placeShortName(
    place?.name ? { ...place, name: placeLabel(place.name, lang) } : place,
    zone
  );
}

/** A place name for a sentence that says "of <place>": Bangla puts the ending
 * on the name itself (কুড়িগ্রামের, London-এর); English leaves it alone. */
export function placeOf(name: string, lang: Lang): string {
  return lang === 'bn' ? bnOf(name) : name;
}
