import { getSurah, loadSurah, PAGE_STARTS, type AyahSpot } from '@/content/quran/text';

// What the reader puts on screen. The files never change (CLAUDE.md rule 2); `onScreen` is the only difference between an
// āyah in its file and on screen.

/** A space before a mark that stands alone: Tanzil sets the pause marks (U+06D6 to U+06DC) off with one. */
const BEFORE_PAUSE = / (?=[\u06D6-\u06DC])/g;
const NO_BREAK = '\u00A0';

/** The āyah with each pause mark kept on its word's line: the space before the mark does not break. Letters, marks and their
 *  order stay as in the file. Owner's yes, 2026-12-25. For the screen only, never for copying. */
export function onScreen(ayah: string): string {
  return ayah.replace(BEFORE_PAUSE, NO_BREAK);
}

/** Cut before the last word, so the number can stay on that word's line. The two joined are the text, unchanged. */
export function splitLastWord(text: string): [string, string] {
  const at = text.lastIndexOf(' ') + 1;
  return [text.slice(0, at), text.slice(at)];
}

/** An āyah to paste elsewhere: the file's characters exactly, then where it is. */
export function copyOf({ surah, ayah }: AyahSpot, surahName: string): string {
  return `${loadSurah(surah).ayahs[ayah - 1]}\n(${surahName} ${surah}:${ayah})`;
}

/** What one row of a scrolling view holds: āyāt `from` to `to` of a surah. */
export interface Block {
  key: string;
  surah: number;
  from: number;
  to: number;
}

const block = (surah: number, from: number, to: number): Block => ({
  key: `${surah}:${from}`,
  surah,
  from,
  to,
});

/** One row per āyah: the List view, and the Page view for a screen reader. */
export function ayahBlocks(surah: number): Block[] {
  const total = getSurah(surah)?.ayahs ?? 0;
  return Array.from({ length: total }, (_, i) => block(surah, i + 1, i + 1));
}

/** The Page view's rows: one per page of the Madinah mushaf, so that a long surah is drawn piece by piece. */
export function pageBlocks(surah: number): Block[] {
  const total = getSurah(surah)?.ayahs ?? 0;
  const cuts = PAGE_STARTS.filter((p) => p.surah === surah && p.ayah > 1).map((p) => p.ayah);
  const starts = [1, ...cuts];
  return starts.map((from, i) => block(surah, from, (starts[i + 1] ?? total + 1) - 1));
}

/** A drawn line of a Page block: where it is, and the last āyah that has begun by its end. */
export interface PlacedLine {
  y: number;
  ayah: number;
}

/** Characters an āyah takes in a Page block after its words: a no-break space, the number's view and a space. */
const TAIL = 3;

/** Which āyah is on which line, from the lines as the phone drew them. Null when they do not add up to the block's text:
 *  then the place is known only to the block. */
export function placeLines(
  ayahs: readonly string[],
  from: number,
  lines: readonly { text: string; y: number }[]
): PlacedLine[] | null {
  const lengths = ayahs.map((a) => a.length + TAIL);
  const total = lengths.reduce((a, b) => a + b, 0);
  const drawn = lines.reduce((a, l) => a + l.text.length, 0);
  // The very last space may be left out of the last line.
  if (drawn !== total && drawn !== total - 1) return null;
  let end = 0;
  let i = 0;
  let nextStart = lengths[0] ?? 0;
  return lines.map((l) => {
    end += l.text.length;
    while (i < ayahs.length - 1 && nextStart < end) {
      i += 1;
      nextStart += lengths[i] ?? 0;
    }
    return { y: l.y, ayah: from + i };
  });
}

/** Where an āyah stands in a Page block, from the top of its first line to the end of its last. */
export interface PlacedAyah {
  ayah: number;
  top: number;
  bottom: number;
}

/** As `placeLines`, for the counting: where each āyah begins and ends. */
export function placeAyahs(
  ayahs: readonly string[],
  from: number,
  lines: readonly { text: string; y: number; height: number }[]
): PlacedAyah[] | null {
  if (!placeLines(ayahs, from, lines)) return null;
  const ends: number[] = [];
  for (const l of lines) ends.push((ends[ends.length - 1] ?? 0) + l.text.length);
  const lineAt = (char: number) => lines[ends.findIndex((end) => char < end)];
  let start = 0;
  return ayahs.map((text, i) => {
    const first = lineAt(start);
    // Its number is its last character; the space after it is not part of it.
    const last = lineAt(start + text.length + TAIL - 2);
    start += text.length + TAIL;
    const bottom = last ?? lines[lines.length - 1];
    return {
      ayah: from + i,
      top: first?.y ?? 0,
      bottom: (bottom?.y ?? 0) + (bottom?.height ?? 0),
    };
  });
}

/** Seconds as 3:05 or 1:02:09 (web `formatReadingTime`). */
export function clockOf(sec: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(sec / 3600);
  const m = Math.floor(sec / 60) % 60;
  return h > 0 ? `${h}:${two(m)}:${two(sec % 60)}` : `${m}:${two(sec % 60)}`;
}

/** Words as the website counts them: what stands between spaces. */
export const wordsOf = ({ surah, ayah }: AyahSpot): number =>
  (loadSurah(surah).ayahs[ayah - 1] ?? '').split(' ').length;

/** The line an āyah begins on. */
export function lineOf(lines: readonly PlacedLine[], ayah: number): PlacedLine | undefined {
  return lines.find((l) => l.ayah >= ayah);
}
