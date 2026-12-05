import type { HijriYmd } from '@bustandeen/core';

import { HIJRI_ERA, HIJRI_MONTHS } from '@/features/events/content/data';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

/** "25 Jumādā al-Ākhirah 1448 AH" / "২৫ জুমাদাল আখিরাহ ১৪৪৮ হিজরি", as the website's `formatHijriDate`. Null when
 *  the engine has no Islamic calendar (Umm al-Qura gave no date). */
export function formatHijri(h: HijriYmd, lang: Lang): string | null {
  const month = HIJRI_MONTHS[h.month - 1]?.[lang];
  if (!h.year || !h.day || !month) return null;
  return `${digits(h.day, lang)} ${month} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
}
