import type { AyahSpot } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

/** Some āyāt of one surah, in order. */
export interface Span {
  surah: number;
  from: number;
  to: number;
}

export const startOf = ({ surah, from }: Span): AyahSpot => ({ surah, ayah: from });

/** "14:40–41", or "7:23" for one āyah. */
export function ayahRef({ surah, from, to }: Span, lang: Lang): string {
  return digits(`${surah}:${from}${to === from ? '' : `–${to}`}`, lang);
}
