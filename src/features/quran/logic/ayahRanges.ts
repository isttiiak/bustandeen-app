import { SURAHS, type AyahSpot } from '@/content/quran/text';

// The khatam's arithmetic, the server's own (web `backend/src/utils/ayahRanges.ts`): what the person sees before their
// reading is sent is what the server will say. Āyāt are 0-based numbers across the mushaf; a set of them is a flat,
// sorted list of inclusive pairs [from, to, from, to, ...].

export const TOTAL_AYAT = 6236;

const STARTS = SURAHS.reduce<number[]>(
  (starts, s, i) => [...starts, (starts[i] ?? 0) + s.ayahs],
  [0]
);

/** 0-based number across the mushaf of an āyah of a surah. */
export const ayahIndex = (surah: number, ayah: number): number =>
  (STARTS[surah - 1] ?? 0) + ayah - 1;

/** The āyah with this number across the mushaf. */
export function ayahAt(index: number): AyahSpot {
  const next = STARTS.findIndex((start) => start > index);
  const surah = next < 0 ? SURAHS.length : next;
  return { surah, ayah: index - (STARTS[surah - 1] ?? 0) + 1 };
}

function toPairs(ranges: readonly number[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < ranges.length; i += 2) {
    pairs.push([ranges[i] as number, ranges[i + 1] as number]);
  }
  return pairs;
}

/** Adds āyāt to a set. `added` is how many of them were not in it yet. */
export function addAyat(
  ranges: readonly number[],
  indexes: readonly number[]
): { ranges: number[]; added: number } {
  const known = toPairs(ranges);
  const fresh = [...new Set(indexes)].filter((i) => !known.some(([a, b]) => i >= a && i <= b));
  const merged: [number, number][] = [];
  const all = [...known, ...fresh.map((i): [number, number] => [i, i])];
  for (const [from, to] of all.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return { ranges: merged.flat(), added: fresh.length };
}

/** Moves the khatam's place over the āyāt read, in mushaf order only: one read ahead of a gap waits in `ahead` until the
 *  gap is read, and one behind the place was already part of this khatam. */
export function advanceKhatam(
  bookmark: number,
  ahead: readonly number[],
  indexes: readonly number[],
  total: number = TOTAL_AYAT
): { bookmark: number; ahead: number[]; advanced: number; completed: boolean } {
  const waiting = addAyat(
    ahead,
    indexes.filter((i) => i >= bookmark)
  ).ranges;
  let pos = bookmark;
  const rest: number[] = [];
  for (const [from, to] of toPairs(waiting)) {
    if (from <= pos) pos = Math.max(pos, to + 1);
    else rest.push(from, to);
  }
  const advanced = pos - bookmark;
  if (pos >= total) return { bookmark: 0, ahead: [], advanced, completed: true };
  return { bookmark: pos, ahead: rest, advanced, completed: false };
}
