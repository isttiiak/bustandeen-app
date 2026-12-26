import { countryName, type HijriYmd } from '@bustandeen/core';

import { HIJRI_ERA, HIJRI_MONTHS, HOLIDAY_LISTS } from '@/features/events/content/data';
import { countryLabel } from '@/features/place/logic/places';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

import type { OpenDay } from './openDay';

/** "25 Jumādā al-Ākhirah 1448 AH" / "২৫ জুমাদাল আখিরাহ ১৪৪৮ হিজরি", as the website's `formatHijriDate`. Null when
 *  the engine has no Islamic calendar (Umm al-Qura gave no date). `open`: a day the moon has not settled names both dates it may be. */
export function formatHijri(h: HijriYmd, lang: Lang, open: OpenDay | null = null): string | null {
  const month = HIJRI_MONTHS[h.month - 1]?.[lang];
  if (!h.year || !h.day || !month) return null;
  if (open === 'thirtieth') {
    return `${thirtiethOrFirst(lang)} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
  }
  if (open === 'maybeEid') {
    return `${firstOrSecond(lang)} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
  }
  return `${digits(h.day, lang)} ${month} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
}

const OR: Record<Lang, string> = { en: 'or', bn: 'অথবা' };

/** "30 Ramaḍān or 1 Shawwāl", for the day the moon has not settled; a caller adds the year. */
export function thirtiethOrFirst(lang: Lang): string {
  const day = (d: number, month: number) =>
    `${digits(d, lang)} ${HIJRI_MONTHS[month - 1]?.[lang] ?? ''}`;
  return `${day(30, 9)} ${OR[lang]} ${day(1, 10)}`;
}

/** "1 or 2 Shawwāl", for the day after it. */
export const firstOrSecond = (lang: Lang): string =>
  `${digits(1, lang)} ${OR[lang]} ${digits(2, lang)} ${HIJRI_MONTHS[9]?.[lang] ?? ''}`;

/** "Ramaḍān or Shawwāl", under the two numbers of a possible 30th. */
export const ramadanOrShawwal = (lang: Lang): string =>
  `${HIJRI_MONTHS[8]?.[lang] ?? ''} ${OR[lang]} ${HIJRI_MONTHS[9]?.[lang] ?? ''}`;

/** The two day numbers an open day may have, for a place too small for words: "30 / 1", "1 / 2". */
export const openNumbers = (open: OpenDay, lang: Lang): string =>
  (open === 'thirtieth' ? [30, 1] : [1, 2]).map((n) => digits(n, lang)).join(' / ');

/** The country's name in the app language. Hermes has no `Intl.DisplayNames` (core's `countryName` then gives
 *  back the code), so the app's own names stand in: the holiday lists' (Bangla for Bangladesh), then the English
 *  table of the place search. Other countries read in English in Bangla (a listed difference, EV-07). */
export function countryNameIn(code: string, lang: Lang): string {
  const name = countryName(code, lang);
  if (name !== code) return name;
  return HOLIDAY_LISTS[code]?.country[lang] ?? countryLabel(code);
}
