import type { QuranBookmark } from '../types';

export interface SavedSurah {
  surah: number;
  /** In the order of the surah. */
  ayahs: number[];
}

/** Saved āyāt by surah, both in the order of the mushaf (web `QuranBookmarks.tsx`). */
export function bySurah(bookmarks: readonly QuranBookmark[]): SavedSurah[] {
  const groups = new Map<number, number[]>();
  for (const { surah, ayah } of bookmarks) {
    groups.set(surah, [...(groups.get(surah) ?? []), ayah]);
  }
  return [...groups]
    .map(([surah, ayahs]) => ({ surah, ayahs: ayahs.sort((a, b) => a - b) }))
    .sort((a, b) => a.surah - b.surah);
}
