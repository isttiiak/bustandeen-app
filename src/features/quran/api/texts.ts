import { getSurah } from '@/content/quran/text';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api/errors';

// Tafsir and transliteration from Quran Foundation, through our server. For guests too, so no account goes with them.
// The texts stay in memory: never in a database, a preference or a log (Quran Foundation's terms).

export interface TafsirEdition {
  id: number;
  name: string;
  /** Author or publisher, as Quran Foundation names it. */
  author: string;
  language: 'en' | 'bn';
}

export interface Tafsir {
  /** The whole text: paragraphs with an empty line between them. */
  text: string;
  /** Which paragraphs are headings. */
  headings: readonly number[];
  /** The first and last āyah this text explains. */
  covers: { from: number; to: number };
  /** Quran Foundation has a text for this āyah in this edition. */
  available: boolean;
  cut: boolean;
  /** The same text on quran.com. */
  url: string;
}

const isEdition = (e: Partial<TafsirEdition> | null): e is TafsirEdition =>
  typeof e?.id === 'number' &&
  typeof e.name === 'string' &&
  typeof e.author === 'string' &&
  (e.language === 'en' || e.language === 'bn');

/** The editions on offer, in the server's order: one can be added or withdrawn without a new app. */
export async function fetchTafsirEditions(): Promise<TafsirEdition[]> {
  const res = await api.request<{ editions?: unknown }>('/quran/tafsir/editions', { auth: 'none' });
  const editions = Array.isArray(res?.editions) ? res.editions.filter(isEdition) : [];
  if (!editions.length) throw new ApiError({ kind: 'decode' });
  return editions;
}

const QURAN_COM = /^https:\/\/quran\.com\//;

export async function fetchTafsir(surah: number, ayah: number, editionId: number): Promise<Tafsir> {
  const res = await api.request<Record<string, unknown>>('/quran/tafsir', {
    query: { surah, ayah, editionId },
    auth: 'none',
  });
  const { text, url, headings, verses, available, cut } = res ?? {};
  if (typeof text !== 'string') throw new ApiError({ kind: 'decode' });
  const covered = (Array.isArray(verses) ? verses : [])
    .map((v) => String(v).split(':').map(Number))
    .flatMap(([s, a]) => (s === surah && a ? [a] : []));
  return {
    text,
    headings: Array.isArray(headings) ? headings.filter((h) => typeof h === 'number') : [],
    covers: { from: Math.min(ayah, ...covered), to: Math.max(ayah, ...covered) },
    available: available !== false && text.trim() !== '',
    cut: cut === true,
    url:
      typeof url === 'string' && QURAN_COM.test(url) ? url : `https://quran.com/${surah}:${ayah}`,
  };
}

/** A line for each āyah of the surah. An answer with one missing is refused: the lines would stand under the wrong āyāt. */
export async function fetchTransliteration(surah: number): Promise<readonly string[]> {
  const res = await api.request<{ ayat?: unknown }>('/quran/transliteration', {
    query: { surah },
    auth: 'none',
  });
  const ayat = res?.ayat;
  if (
    !Array.isArray(ayat) ||
    ayat.length !== getSurah(surah)?.ayahs ||
    !ayat.every((a) => typeof a === 'string' && a.trim() !== '')
  ) {
    throw new ApiError({ kind: 'decode' });
  }
  return ayat;
}
