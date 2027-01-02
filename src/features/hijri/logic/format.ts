import { COUNTRY_NAMES_BN } from '@/content/countryNamesBn';
import { countryName, type HijriYmd } from '@bustandeen/core';

import { HIJRI_ERA, HIJRI_MONTHS, HOLIDAY_LISTS } from '@/features/events/content/data';
import { countryLabel } from '@/features/place/logic/places';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

import type { OpenDate } from './answers';

/** "25 Jumādā al-Ākhirah 1448 AH" / "২৫ জুমাদাল আখিরাহ ১৪৪৮ হিজরি", as the website's `formatHijriDate`. Null when
 *  the engine has no Islamic calendar (Umm al-Qura gave no date). `open`: a day the moon has not settled names both dates it may be. */
export function formatHijri(h: HijriYmd, lang: Lang, open: OpenDate | null = null): string | null {
  const month = HIJRI_MONTHS[h.month - 1]?.[lang];
  if (!h.year || !h.day || !month) return null;
  if (open) return `${eitherDay(open, lang)} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
  return `${digits(h.day, lang)} ${month} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
}

const OR: Record<Lang, string> = { en: 'or', bn: 'অথবা' };

/** The month before the 1st that is not settled: a 30th of it, or the 1st of the next. */
const ENDING: Record<OpenDate, 8 | 9> = {
  thirtieth: 9,
  maybeEid: 9,
  thirtiethShaban: 8,
  firstRamadan: 8,
};
const isThirtieth = (open: OpenDate) => open === 'thirtieth' || open === 'thirtiethShaban';
const monthName = (month: number, lang: Lang) => HIJRI_MONTHS[month - 1]?.[lang] ?? '';

/** "30 Ramaḍān or 1 Shawwāl", or "1 or 2 Shawwāl" for the day after it; a caller adds the year. */
export function eitherDay(open: OpenDate, lang: Lang): string {
  const ending = ENDING[open];
  const next = monthName(ending + 1, lang);
  return isThirtieth(open)
    ? `${digits(30, lang)} ${monthName(ending, lang)} ${OR[lang]} ${digits(1, lang)} ${next}`
    : `${digits(1, lang)} ${OR[lang]} ${digits(2, lang)} ${next}`;
}

/** "Ramaḍān or Shawwāl", under the two numbers of a possible 30th; null for the day after it. */
export const eitherMonth = (open: OpenDate, lang: Lang): string | null =>
  isThirtieth(open)
    ? `${monthName(ENDING[open], lang)} ${OR[lang]} ${monthName(ENDING[open] + 1, lang)}`
    : null;

/** The two day numbers an open day may have, for a place too small for words: "30 / 1", "1 / 2". */
export const openNumbers = (open: OpenDate, lang: Lang): string =>
  (isThirtieth(open) ? [30, 1] : [1, 2]).map((n) => digits(n, lang)).join(' / ');

/** The country's name in the app language. Hermes has no `Intl.DisplayNames` (core's `countryName` then gives
 *  back the code), so the app's own names stand in: in Bangla those of the profile's countries, then the holiday lists',
 *  then the English table of the place search. */
export function countryNameIn(code: string, lang: Lang): string {
  const name = countryName(code, lang);
  if (name !== code) return name;
  if (lang === 'bn' && COUNTRY_NAMES_BN[code]) return COUNTRY_NAMES_BN[code];
  return HOLIDAY_LISTS[code]?.country[lang] ?? countryLabel(code);
}

/** Countries of core's zone table and profile list that take "the" in an English sentence. */
const WITH_THE = new Set(['AE', 'GB', 'MV', 'NL', 'PH', 'US']);
/** The country after "in": "in the United Kingdom". Bangla has no article. */
export const inCountry = (code: string, lang: Lang): string =>
  lang === 'en' && WITH_THE.has(code)
    ? `the ${countryNameIn(code, lang)}`
    : countryNameIn(code, lang);
