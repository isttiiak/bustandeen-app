// Port of web `utils/scrollCounter.ts`, unchanged.

/**
 * Which āyāt were read in a view that scrolls (List and Page).
 *
 * An āyah counts once it was on screen long enough for its length AND its end
 * has moved up past the reading line. So one flung past is not counted, and
 * neither is one still waiting below the line. At the very end nothing moves
 * any more: there the āyāt left on screen count one after another, each after
 * its own reading time.
 */
export interface SeenAyah {
  /** Position in what is laid out, top to bottom */
  i: number;
  words: number;
  /** Where its last line ends, in px from the top of the screen */
  bottom: number;
}

/** The reading line, as a share of the screen's height from the top. */
export const READING_LINE = 0.35;

const PACE = {
  list: { perWord: 0.15, min: 0.8 },
  // Arabic only, for those who read fast
  page: { perWord: 0.1, min: 0.6 },
} as const;
const MAX_SEC = 6;
/** At the end every āyah takes its turn, at an unhurried pace. */
const END_FACTOR = 2;

export function secondsToRead(words: number, view: keyof typeof PACE): number {
  const { perWord, min } = PACE[view];
  return Math.min(MAX_SEC, Math.max(min, words * perWord));
}

export class ScrollCounter {
  private seen = new Map<number, { sec: number; need: number }>();
  private done = new Set<number>();
  private atEndSec = 0;

  constructor(private readonly view: keyof typeof PACE) {}

  /**
   * `sec` more on screen for these āyāt (in order, all that show at least
   * partly). Returns the ones that are now read.
   */
  tick(sec: number, onScreen: readonly SeenAyah[], line: number, atEnd: boolean): number[] {
    const first = onScreen[0];
    if (!first) return [];
    const read: number[] = [];
    const bottoms = new Map<number, number>();
    for (const a of onScreen) {
      bottoms.set(a.i, a.bottom);
      if (this.done.has(a.i)) continue;
      const s = this.seen.get(a.i) ?? { sec: 0, need: secondsToRead(a.words, this.view) };
      s.sec += sec;
      this.seen.set(a.i, s);
    }
    for (const [i, s] of this.seen) {
      const passed = i < first.i || (bottoms.get(i) ?? Infinity) < line;
      if (passed && s.sec >= s.need) read.push(i);
    }
    this.atEndSec = atEnd ? this.atEndSec + sec : 0;
    if (atEnd) {
      for (const a of onScreen) {
        if (this.done.has(a.i) || read.includes(a.i)) continue;
        const need = secondsToRead(a.words, this.view) * END_FACTOR;
        if (this.atEndSec < need) break;
        this.atEndSec -= need;
        read.push(a.i);
      }
    }
    return this.finish(read);
  }

  /** The reader says they are done here: what was on screen long enough counts. */
  settle(): number[] {
    return this.finish([...this.seen].filter(([, s]) => s.sec >= s.need).map(([i]) => i));
  }

  private finish(read: number[]): number[] {
    for (const i of read) {
      this.done.add(i);
      this.seen.delete(i);
    }
    return read.sort((a, b) => a - b);
  }
}
