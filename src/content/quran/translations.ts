import { EDITIONS as FILED, TRANSLATION_FILES } from './translationFiles';

// The translations inside the app: QuranEnc.com's, unchanged, footnotes included (scripts/sync-translations.mjs). Never edit,
// mend or shorten one: a mistake is reported to QuranEnc and comes back with their next version.

export type EditionKey = (typeof FILED)[number]['key'];

/** One file of assets/quran/translations. */
export interface TranslatedSurah {
  source: string;
  surah: number;
  /** The translation, and its footnotes where it has any. */
  ayahs: (readonly [string] | readonly [string, string])[];
}

export interface Edition {
  key: EditionKey;
  lang: 'en' | 'bn';
  /** As QuranEnc names it. */
  title: string;
  version: string;
  /** In the list of choices, written as the website writes its own, in each language of the app. */
  label: Record<'en' | 'bn', string>;
}

const LABELS: Record<EditionKey, Edition['label']> = {
  english_saheeh: {
    en: 'English: Noor International Center',
    bn: 'ইংরেজি: নূর ইন্টারন্যাশনাল সেন্টার',
  },
  bengali_rwwad: {
    en: 'Bengali: Rowwad Translation Center',
    bn: 'বাংলা: রুওয়াদ ট্রান্সলেশন সেন্টার',
  },
};

export const EDITIONS: readonly Edition[] = FILED.map((e) => ({ ...e, label: LABELS[e.key] }));

export const editionUrl = (key: EditionKey) => `https://quranenc.com/en/browse/${key}`;

export const getEdition = (key: EditionKey): Edition =>
  EDITIONS.find((e) => e.key === key) as Edition;

export function loadTranslation(
  key: EditionKey,
  surah: number,
  ayah: number
): { text: string; notes?: string } {
  const [text = '', notes] = TRANSLATION_FILES[key][surah - 1]?.().ayahs[ayah - 1] ?? [];
  return { text, notes };
}
