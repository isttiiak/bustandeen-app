import type { EditionKey } from '@/content/quran/translations';

// How large the words of a card are. Nothing is ever cut: the Quran's words may not be, and the translations may only be shown
// whole, with their footnotes (QuranEnc's terms). So the words shrink, and when they would be too small to read on a phone, a
// translation is left out as a whole.

/** Sizes of the Arabic in pixels of the picture, each about 6% smaller than the one before. */
export const SIZES: readonly number[] = Array.from({ length: 28 }, (_, i) =>
  Math.round(122 * 0.945 ** i)
);
/** The smallest Arabic beside a translation, and alone. On a phone the picture is about a third as wide as its pixels. */
export const LEAST = { withMeaning: 34, alone: 27 } as const;

const between = (least: number, n: number, most: number) =>
  Math.round(Math.min(most, Math.max(least, n)));
export const meaningSize = (arabic: number) => between(22, arabic * 0.5, 42);
export const notesSize = (arabic: number) => between(17, arabic * 0.34, 24);

export interface Fit {
  /** Place in `SIZES`. */
  size: number;
  /** The translations on the card: the chosen ones, or fewer. */
  editions: readonly EditionKey[];
  /** Not even the Arabic alone fits: too many āyāt for this shape. */
  over: boolean;
}

/** The first try: about the size at which so much Arabic fills the room. One too large only costs another try. */
export function firstFit(letters: number, room: number, editions: readonly EditionKey[]): Fit {
  // A letter with its marks is about a quarter as wide as the text is high, a line twice as high.
  const fills = (px: number) => letters * 0.24 * px * px * 2 * (editions.length ? 1.5 : 1);
  const least = editions.length ? LEAST.withMeaning : LEAST.alone;
  const readable = SIZES.filter((px) => px >= least);
  const size = readable.findIndex((px) => fills(px) <= room);
  return { size: Math.max(0, size === -1 ? readable.length - 1 : size - 2), editions, over: false };
}

/** The next try after one that was too high. Null when there is none. */
export function nextFit(fit: Fit, letters: number, room: number): Fit | null {
  const next = SIZES[fit.size + 1] ?? 0;
  if (next >= (fit.editions.length ? LEAST.withMeaning : LEAST.alone))
    return { ...fit, size: fit.size + 1 };
  if (fit.editions.length) return firstFit(letters, room, fit.editions.slice(0, -1));
  return fit.over ? null : { ...fit, over: true };
}
