import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { AyahSpot } from '@/content/quran/text';
import { ApiError } from '@/lib/api/errors';
import { KEEP_MS, useSharedQuery } from '@/lib/query';

import {
  fetchTafsir,
  fetchTafsirEditions,
  fetchTransliteration,
  type TafsirEdition,
} from '../api/texts';
import { useTafsirPrefs } from '../store';

/** One text can be long: it is let go this long after it was closed. */
const LET_GO_MS = 30 * 60_000;

/** The text waits for its transliteration no longer than this: laying a long surah out twice is slow. */
const WAIT_MS = 1500;

/** Why nothing came: no connection, or anything else. */
export type TextProblem = 'offline' | 'failed';
const problemOf = (e: Error | null): TextProblem | null =>
  e && (e instanceof ApiError && e.kind === 'network' ? 'offline' : 'failed');

/** The edition to open: the chosen one while it is offered, else the first in the app's language. */
export const editionToOpen = (
  editions: readonly TafsirEdition[],
  chosen: number | null,
  lang: string
): TafsirEdition | undefined =>
  editions.find((e) => e.id === chosen) ?? editions.find((e) => e.language === lang) ?? editions[0];

/** The tafsir of one āyah in the person's edition. */
export function useTafsir({ surah, ayah }: AyahSpot) {
  const { i18n } = useTranslation();
  const { edition: chosen } = useTafsirPrefs();
  const list = useSharedQuery({
    domain: 'tafsir',
    key: ['editions'],
    fetch: fetchTafsirEditions,
    staleTime: KEEP_MS,
  });
  const editions = list.data ?? [];
  const edition = editionToOpen(editions, chosen, i18n.language);
  const id = edition?.id ?? 0;
  const text = useSharedQuery({
    domain: 'tafsir',
    key: ['text', surah, ayah, id],
    fetch: () => fetchTafsir(surah, ayah, id),
    enabled: id > 0,
    staleTime: KEEP_MS,
    gcTime: LET_GO_MS,
  });
  const at = edition ? text : list;
  return {
    editions,
    edition,
    tafsir: text.data,
    problem: at.isFetching ? null : problemOf(at.error),
    retry: () => void at.refetch(),
  };
}

/** The transliteration of a surah, asked for only when it is shown. */
export function useTransliteration(surah: number, on: boolean) {
  const { data, error, isFetching, refetch } = useSharedQuery({
    domain: 'transliteration',
    key: [surah],
    fetch: () => fetchTransliteration(surah),
    enabled: on,
    staleTime: KEEP_MS,
    gcTime: LET_GO_MS,
  });
  const [waited, setWaited] = useState(0);
  const due = on && isFetching && !data;
  useEffect(() => {
    if (!due) return;
    const enough = setTimeout(() => setWaited(surah), WAIT_MS);
    return () => clearTimeout(enough);
  }, [due, surah]);
  return {
    lines: on ? data : undefined,
    /** On its way, and worth waiting for. */
    waiting: due && waited !== surah,
    problem: on && !isFetching && !data ? problemOf(error) : null,
    retry: () => void refetch(),
  };
}
