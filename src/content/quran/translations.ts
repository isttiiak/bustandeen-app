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
  /** In the list of choices, written as the website writes its own. */
  label: string;
}

const LABELS: Record<EditionKey, string> = {
  english_saheeh: 'English: Noor International Center',
  bengali_rwwad: 'Bengali: Rowwad Translation Center',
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
