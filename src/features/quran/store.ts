import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import type { EditionKey } from '@/content/quran/translations';
import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';

import { selectedEditions } from './logic/editions';

// How the reader shows the Quran: web keys, ranges and defaults (web `utils/quranPrefs.ts`). The web's font choice
// (`bustandeen_arabic_font`) is neither read nor written: the app has one Quran font (owner, 2026-12-25).

export const READER_VIEWS = ['one', 'list', 'page'] as const;
export type ReaderView = (typeof READER_VIEWS)[number];

/** `step` is the app's own (buttons instead of the web's slider). */
export const ARABIC_SIZE = { min: 22, max: 52, def: 30, step: 2 } as const;
export const MEANING_SIZE = { min: 12, max: 26, def: 15, step: 1 } as const;
export const TAFSIR_SIZE = { min: 13, max: 28, def: 17, step: 1 } as const;
export const TRANSLIT_SIZE = { min: 11, max: 24, def: 14, step: 1 } as const;
type Range = { min: number; max: number; def: number };

/** The transliteration is not offered until a person has read some surahs of it and the owner has said yes: until then only
 *  development builds have it. This is the one switch. */
export const TRANSLIT_OFFERED: boolean = __DEV__;

export function getReaderView(): ReaderView {
  const saved = prefStore.getString(PREF_KEYS.quranView);
  return READER_VIEWS.find((v) => v === saved) ?? 'one';
}

export function setReaderView(view: ReaderView): void {
  prefStore.setString(PREF_KEYS.quranView, view);
}

const readSize = (key: string, { min, max, def }: Range): number => {
  const n = Number(prefStore.getString(key));
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const writeSize = (key: string, { min, max }: Range, px: number) =>
  prefStore.setString(key, String(Math.min(max, Math.max(min, px))));

export const getArabicSize = () => readSize(PREF_KEYS.quranArabicSize, ARABIC_SIZE);
export const setArabicSize = (px: number) => writeSize(PREF_KEYS.quranArabicSize, ARABIC_SIZE, px);
export const getMeaningSize = () => readSize(PREF_KEYS.quranMeaningSize, MEANING_SIZE);
export const setMeaningSize = (px: number) =>
  writeSize(PREF_KEYS.quranMeaningSize, MEANING_SIZE, px);

export const getTafsirSize = () => readSize(PREF_KEYS.quranTafsirSize, TAFSIR_SIZE);
export const setTafsirSize = (px: number) => writeSize(PREF_KEYS.quranTafsirSize, TAFSIR_SIZE, px);
/** Null until one is chosen. */
const getTafsirEdition = () => Number(prefStore.getString(PREF_KEYS.quranTafsirEdition)) || null;
export const setTafsirEdition = (id: number) =>
  prefStore.setString(PREF_KEYS.quranTafsirEdition, String(id));

export function useTafsirPrefs(): { size: number; edition: number | null } {
  return {
    size: useSyncExternalStore(subscribePrefs, getTafsirSize),
    edition: useSyncExternalStore(subscribePrefs, getTafsirEdition),
  };
}

/** Off by default. A choice made on the website shows nothing here while it is not offered. */
export const getTranslit = () =>
  TRANSLIT_OFFERED && prefStore.getString(PREF_KEYS.quranTranslit) === '1';
export const setTranslit = (on: boolean) =>
  prefStore.setString(PREF_KEYS.quranTranslit, on ? '1' : '0');
export const getTranslitSize = () => readSize(PREF_KEYS.quranTranslitSize, TRANSLIT_SIZE);
export const setTranslitSize = (px: number) =>
  writeSize(PREF_KEYS.quranTranslitSize, TRANSLIT_SIZE, px);

export function useTranslitPrefs(): { on: boolean; size: number } {
  return {
    on: useSyncExternalStore(subscribePrefs, getTranslit),
    size: useSyncExternalStore(subscribePrefs, getTranslitSize),
  };
}

const savedEditions = () => prefStore.getString(PREF_KEYS.quranEditions);
export const setEditions = (keys: readonly EditionKey[]) =>
  prefStore.setString(PREF_KEYS.quranEditions, JSON.stringify(keys));

/** The translations to show. The same list until the choice or the language changes. */
export function useEditions(): readonly EditionKey[] {
  const { i18n } = useTranslation();
  const saved = useSyncExternalStore(subscribePrefs, savedEditions);
  return useMemo(() => selectedEditions(saved, i18n.language), [saved, i18n.language]);
}

export function useReaderPrefs(): {
  view: ReaderView;
  size: number;
  meaningSize: number;
  editions: readonly EditionKey[];
} {
  return {
    view: useSyncExternalStore(subscribePrefs, getReaderView),
    size: useSyncExternalStore(subscribePrefs, getArabicSize),
    meaningSize: useSyncExternalStore(subscribePrefs, getMeaningSize),
    editions: useEditions(),
  };
}
