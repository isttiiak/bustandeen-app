import { EDITIONS, type EditionKey } from '@/content/quran/translations';

// Which translations the reader shows, up to two (web `selectedTranslations`): until the person chooses, the one of the app's
// language, worked out on every read and never stored; a choice stays, whatever the language.

const BY_LANGUAGE: Record<string, EditionKey> = { en: 'english_saheeh', bn: 'bengali_rwwad' };

export function selectedEditions(saved: string | undefined, lang: string): EditionKey[] {
  const byLanguage = BY_LANGUAGE[lang] ?? 'english_saheeh';
  try {
    const list: unknown = saved ? JSON.parse(saved) : [];
    const known = EDITIONS.map((e) => e.key);
    const valid = Array.isArray(list)
      ? [...new Set(list)].flatMap((id) => known.find((k) => k === id) ?? []).slice(0, 2)
      : [];
    return valid.length ? valid : [byLanguage];
  } catch {
    return [byLanguage];
  }
}

/** The choice with another first translation; the second stays, unless it is the same (web `setPrimary`). */
export const withFirst = (now: readonly EditionKey[], id: EditionKey): EditionKey[] => [
  id,
  ...now.slice(1, 2).filter((k) => k !== id),
];

/** The choice with another second translation, or none (web `setSecondary`). */
export const withSecond = (now: readonly EditionKey[], id: EditionKey | null): EditionKey[] => [
  ...now.slice(0, 1),
  ...(id && id !== now[0] ? [id] : []),
];
