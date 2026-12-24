import { countryName, type HijriYmd } from '@bustandeen/core';

import { HIJRI_ERA, HIJRI_MONTHS, HOLIDAY_LISTS } from '@/features/events/content/data';
import { countryLabel } from '@/features/place/logic/places';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

/** "25 Jumādā al-Ākhirah 1448 AH" / "২৫ জুমাদাল আখিরাহ ১৪৪৮ হিজরি", as the website's `formatHijriDate`. Null when
 *  the engine has no Islamic calendar (Umm al-Qura gave no date). */
export function formatHijri(h: HijriYmd, lang: Lang): string | null {
  const month = HIJRI_MONTHS[h.month - 1]?.[lang];
  if (!h.year || !h.day || !month) return null;
  return `${digits(h.day, lang)} ${month} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
}

/** The country's name in the app language. Hermes has no `Intl.DisplayNames` (core's `countryName` then gives
 *  back the code), so the app's own names stand in: the holiday lists' (Bangla for Bangladesh), then the English
 *  table of the place search. Other countries read in English in Bangla (a listed difference, EV-07). */
export function countryNameIn(code: string, lang: Lang): string {
  const name = countryName(code, lang);
  if (name !== code) return name;
  return HOLIDAY_LISTS[code]?.country[lang] ?? countryLabel(code);
}
