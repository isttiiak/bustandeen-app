import {
  CORE_ZIKR,
  DEFAULT_MEANINGS,
  FULL_PREDEFINED,
  PREDEFINED_TYPES,
  ZIKR_DISPLAY_BN,
  ZIKR_LIBRARY,
  type LibraryItem,
} from './data';

export * from './data';

// How the counter shows a zikr, in the web's order (`pages/ZikrCounter.tsx`): the built-in meaning
// first, then the library's compact form. Custom zikr (added by the user) come with sync later.

export const DEFAULT_ZIKR = PREDEFINED_TYPES[0]!;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const LIBRARY_ITEMS: readonly LibraryItem[] = ZIKR_LIBRARY.flatMap((c) => c.items);

export function findLibraryItem(name: string): LibraryItem | undefined {
  return LIBRARY_ITEMS.find((i) => same(i.name, name));
}

export const isPredefined = (name: string) => PREDEFINED_TYPES.some((p) => same(p, name));
export const isCore = (name: string) => CORE_ZIKR.some((c) => same(c, name));
/** A zikr the app can show: built in or in the library. */
export const isKnownZikr = (name: string) => isPredefined(name) || !!findLibraryItem(name);

/** The name to show: the web's Bangla display name in Bangla, else the server name. */
export function zikrName(type: string, lang: string): string {
  return lang === 'bn' ? (ZIKR_DISPLAY_BN[type] ?? type) : type;
}

export interface ZikrDisplay {
  arabic: string;
  transliteration: string;
  meaning: string;
}

/** What the counter card shows for `type`. `t` resolves the built-in meanings' i18n keys. */
export function zikrDisplay(
  type: string,
  lang: string,
  t: (key: string) => string
): ZikrDisplay | null {
  const builtIn = DEFAULT_MEANINGS[type];
  if (builtIn) {
    return {
      arabic: builtIn.arabic,
      transliteration: builtIn.transliteration,
      meaning: t(builtIn.meaningKey),
    };
  }
  const item = findLibraryItem(type);
  if (!item) return null;
  return {
    arabic: item.shortArabic ?? item.arabic,
    transliteration: item.transliteration ?? '',
    meaning: lang === 'bn' && item.meaningBn ? item.meaningBn : (item.shortMeaning ?? item.meaning),
  };
}

/** The library item when it holds a fuller form than the counter card shows (`shortArabic` / `shortMeaning`). */
function fullerLibraryItem(type: string): LibraryItem | undefined {
  const item = findLibraryItem(type);
  return item && (item.shortArabic || item.shortMeaning) ? item : undefined;
}

/**
 * The whole zikr for the "Read in full" sheet. Like the web's `ZikrReferencePanel`: a library item's full text,
 * else the built-in's full text the library does not hold (Ayatul Kursi), else what the counter shows, untrimmed.
 * One difference: a built-in whose library entry is no longer than the card keeps its own wording, so the sheet
 * continues the text the arch began (the web would switch to the library's wording).
 */
export function zikrFullText(
  type: string,
  lang: string,
  t: (key: string) => string
): ZikrDisplay | null {
  const item = DEFAULT_MEANINGS[type] ? fullerLibraryItem(type) : findLibraryItem(type);
  if (item) {
    return {
      arabic: item.arabic,
      transliteration: item.transliteration ?? '',
      meaning: lang === 'bn' && item.meaningBn ? item.meaningBn : item.meaning,
    };
  }
  const full = FULL_PREDEFINED[type];
  if (full) return { arabic: full.arabic, transliteration: '', meaning: t(full.meaningKey) };
  return zikrDisplay(type, lang, t);
}

/** True when the zikr has more text than the counter card holds. A card cut short by its line limits
 *  (`ARCH_LINES`) is found on the screen, from the text layout. */
export function hasFullerText(type: string): boolean {
  return !!fullerLibraryItem(type) || !!FULL_PREDEFINED[type];
}

/** Lines the arch gives each part, so even the longest zikr fits it. */
export const ARCH_LINES = { arabic: 2, transliteration: 2, meaning: 3 } as const;

/** True when a text drawn in `maxLines` lines was cut: more lines than allowed, or fewer characters drawn than
 *  the text has (Android reports only the lines it draws; iOS reports them all). */
export function wasCut(
  text: string,
  lines: readonly { text: string }[],
  maxLines: number
): boolean {
  const strip = (s: string) => s.replace(/[\s\u2026]/g, '');
  return (
    lines.length > maxLines || strip(lines.map((l) => l.text).join('')).length < strip(text).length
  );
}

/** The library item's meaning in the language (the web shows `meaningBn` in Bangla). */
export function libraryMeaning(item: LibraryItem, lang: string): string {
  return lang === 'bn' && item.meaningBn ? item.meaningBn : (item.shortMeaning ?? item.meaning);
}

export { same as sameZikrName };
