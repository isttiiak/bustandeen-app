import { SURAHS, type Surah } from '@/content/quran/text';

const BANGLA_ZERO = 0x09e6;
/** Bangla digits as 0 to 9: a Bangla keyboard may type them. */
export const latinDigits = (s: string) =>
  s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - BANGLA_ZERO));

/** The website's search (`pages/QuranBrowse.tsx`): name, English meaning or number. The app also finds the Bangla name and
 *  a number in Bangla digits. */
export function searchSurahs(query: string): readonly Surah[] {
  const needle = latinDigits(query.trim().toLowerCase()).normalize('NFC');
  if (!needle) return SURAHS;
  return SURAHS.filter(
    (s) =>
      s.name.toLowerCase().includes(needle) ||
      s.meaning.toLowerCase().includes(needle) ||
      s.nameBn.normalize('NFC').includes(needle) ||
      String(s.number) === needle
  );
}
