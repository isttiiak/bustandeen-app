import { PAGE_STARTS } from '@/content/quran/text';
import { ayahIndex, TOTAL_AYAT } from '@/features/quran/logic/ayahRanges';

// "Your Ramadan day" (owner, 2026-12-29): the page shows the one thing that matters at this hour. These parts only choose
// what is shown; no ruling hangs on them. Pure: the screen passes the time and core's times.

/** The part of the day: before suhoor ends, the fast, the last minutes before iftar, and the evening and night after it. */
export type DayPart = 'suhoor' | 'day' | 'iftar' | 'night';

/** How long before suhoor's end the page turns to suhoor, and before iftar to iftar, in minutes. */
export const SUHOOR_MIN = 90;
export const IFTAR_MIN = 30;

export interface PartTimes {
  sehri: Date;
  fajr: Date;
  maghrib: Date;
}

export function dayPart(now: Date, today: PartTimes): DayPart {
  const before = (at: Date, minutes: number) => at.getTime() - minutes * 60_000;
  if (now >= today.maghrib) return 'night';
  if (now.getTime() >= before(today.maghrib, IFTAR_MIN)) return 'iftar';
  // From suhoor's end, a few minutes before Fajr, nothing on the page may call people to eat.
  if (now >= today.sehri) return 'day';
  return now.getTime() >= before(today.sehri, SUHOOR_MIN) ? 'suhoor' : 'night';
}

/** Where the sun or the moon stands on the arch: the fast from suhoor's end to Maghrib, the night from Maghrib to
 *  suhoor's end. Null when the evening before or the morning after has no times. */
export function skyAt(
  now: Date,
  today: PartTimes,
  yesterday: PartTimes | null,
  tomorrow: PartTimes | null
): { at: number; night: boolean } | null {
  const between = (from: Date | undefined, to: Date | undefined, night: boolean) =>
    from && to && to > from
      ? { at: Math.min(1, Math.max(0, (+now - +from) / (+to - +from))), night }
      : null;
  if (now >= today.maghrib) return between(today.maghrib, tomorrow?.sehri, true);
  if (now < today.sehri) return between(yesterday?.maghrib, today.sehri, true);
  return between(today.sehri, today.maghrib, false);
}

/** The steps of one Ramadan day in its own order: the night comes first and belongs to the fast after it. */
export const DAY_STEPS = ['tarawih', 'tahajjud', 'suhoor', 'quran', 'iftar'] as const;
export type DayStep = (typeof DAY_STEPS)[number];

/** The step this part of the day is about. */
export function stepNow(part: DayPart, tarawihDone: boolean): DayStep {
  if (part === 'night') return tarawihDone ? 'tahajjud' : 'tarawih';
  return part === 'day' ? 'quran' : part;
}

const PAGE_FIRST = PAGE_STARTS.map((p) => ayahIndex(p.surah, p.ayah));

/** Whole pages of the 604 behind a khatam that has `read` āyāt in order. */
export function pagesRead(read: number): number {
  if (read >= TOTAL_AYAT) return PAGE_FIRST.length;
  const next = PAGE_FIRST.findIndex((first) => first > read);
  return (next < 0 ? PAGE_FIRST.length : next) - 1;
}

export interface KhatamPace {
  /** Pages for today, so that the khatam ends with Ramadan. */
  target: number;
  /** Of them read today, never more than the target. */
  done: number;
}

/**
 * The pages to read today to finish by Eid, shared evenly over the days left. It is counted from where the day began, so
 * reading brings today to its end and does not move the target. `days`: the days left with this one, at least one.
 */
export function khatamPace(read: number, readToday: number, days: number): KhatamPace {
  const before = pagesRead(Math.max(0, read - readToday));
  const target = Math.ceil((PAGE_FIRST.length - before) / Math.max(1, days));
  return { target, done: Math.min(target, Math.max(0, pagesRead(read) - before)) };
}
