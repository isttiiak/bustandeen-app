import { getSurah, type Surah } from '@/content/quran/text';
import type { Lang } from '@/lib/i18n';

export function surahName(s: Surah, lang: Lang): string {
  return lang === 'bn' ? s.nameBn : s.name;
}

export function nameOf(surah: number, lang: Lang): string {
  const s = getSurah(surah);
  return s ? surahName(s, lang) : '';
}
