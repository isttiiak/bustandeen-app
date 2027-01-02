import { getSurah, loadSurah } from '@/content/quran/text';
import { getEdition, loadTranslation, type EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';

import { nameOf } from '../logic/names';

/** What is shared: one āyah or a few that follow each other in a surah. */
export interface Passage {
  surah: number;
  from: number;
  to: number;
}

/** More than this is a page to read, not a card. */
export const MOST_AYAT = 10;

export const lastOf = ({ surah, from }: Passage): number =>
  Math.min(getSurah(surah)?.ayahs ?? from, from + MOST_AYAT - 1);

/** The āyāt as in their file. */
export const ayatOf = ({ surah, from, to }: Passage): readonly string[] =>
  loadSurah(surah).ayahs.slice(from - 1, to);

/** "2:255", or "112:1-4". */
export function spotOf({ surah, from, to }: Passage, lang: Lang): string {
  const n = (x: number) => digits(x, lang);
  return `${n(surah)}:${n(from)}${to > from ? `-${n(to)}` : ''}`;
}

export const whereOf = (passage: Passage, lang: Lang): string =>
  `${nameOf(passage.surah, lang)} · ${spotOf(passage, lang)}`;

export interface Meaning {
  ayahs: readonly { n: number; text: string }[];
  /** The footnotes of them all. They belong to the translation and go wherever it goes. */
  notes: string;
}

export function meaningOf({ surah, from, to }: Passage, edition: EditionKey): Meaning {
  const all = Array.from({ length: to - from + 1 }, (_, i) => ({
    n: from + i,
    ...loadTranslation(edition, surah, from + i),
  }));
  return {
    ayahs: all.map(({ n, text }) => ({ n, text })),
    notes: all.flatMap(({ notes }) => notes ?? []).join('\n'),
  };
}

/** Publisher, source and version, as QuranEnc asks for. */
export function creditOf(edition: EditionKey): string {
  const { title, version } = getEdition(edition);
  return `${title}, QuranEnc.com ${version}`;
}

/** The same as words: the file's characters exactly, where they are, and each translation whole with its source. */
export function passageText(passage: Passage, editions: readonly EditionKey[], lang: Lang): string {
  const one = passage.from === passage.to;
  const arabic = ayatOf(passage)
    .map((text, i) => (one ? text : `${text} (${passage.from + i})`))
    .join('\n');
  const meanings = editions.map((key) => {
    const { ayahs, notes } = meaningOf(passage, key);
    const text = ayahs.map((a) => (one ? a.text : `(${a.n}) ${a.text}`)).join('\n');
    return [text, notes, `(${creditOf(key)})`].filter(Boolean).join('\n');
  });
  return [`${arabic}\n(${nameOf(passage.surah, lang)} ${spotOf(passage, lang)})`, ...meanings].join(
    '\n\n'
  );
}
