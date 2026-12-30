import type { Step } from './flow';

// One day over the garden, as a number: 0 is just after Fajr, 1 Dhuhr, 2 Asr, 3 Maghrib, 4 Isha. A picture of a day, never
// a prayer time.

export const DAY_FROM = -0.1;
export const DAY_TO = 5.4;
/** Long enough to read one card, and short enough that nobody waits for the next (owner, 2026-12-30: 4 s was slow). */
export const MS_PER_PART = 2500;

/** What the app keeps, one thing for each part of the day. */
export const FEATURES = ['times', 'salat', 'quran', 'fasting', 'zikr'] as const;
export const featureAt = (day: number): number => {
  'worklet';
  return Math.max(0, Math.min(FEATURES.length - 1, Math.floor(day + 0.1)));
};

/** Where the day stands on each page: the story itself runs from sunrise into the night. */
export const DAY_AT: Record<Step, number> = {
  welcome: 0.12,
  day: 0.12,
  place: 0.8,
  times: 1.5,
  note: 2.3,
  reminders: 3.15,
  look: 4.25,
  account: 4.45,
  choices: 4.45,
};

/** How far the garden has grown: 0 a seed, 7 in flower. It grows when a question is skipped too: it is no prize. */
export const GROWN_AT: Record<Step, number> = {
  welcome: 1.3,
  day: 2.3,
  place: 3.2,
  times: 3.9,
  note: 4.5,
  reminders: 5.1,
  look: 6,
  account: 7,
  choices: 7,
};

const clamp = (x: number) => {
  'worklet';
  return Math.max(0, Math.min(1, x));
};
const smooth = (from: number, to: number, x: number) => {
  'worklet';
  const u = clamp((x - from) / (to - from));
  return u * u * (3 - 2 * u);
};

/** 0 by day, 1 at night; the end of the night meets the first light of the next day. */
export function nightAt(day: number): number {
  'worklet';
  if (day > 4.8) return 1 - 0.55 * smooth(4.8, DAY_TO, day);
  if (day < 1) return 0.45 * (1 - smooth(DAY_FROM, 0.6, day));
  return smooth(3.1, 3.8, day);
}

/** The warm light low in the sky, around sunrise and sunset. */
export function warmAt(day: number): number {
  'worklet';
  if (day > 4.8) return 0.6 * smooth(4.8, DAY_TO, day);
  if (day < 1.5) return 0.6 + 0.4 * smooth(DAY_FROM, 0.15, day) - smooth(0.25, 0.9, day);
  return smooth(2.4, 3.1, day) * (1 - smooth(3.4, 3.9, day));
}

export interface SkySpot {
  x: number;
  y: number;
}
/** The sun rises behind the hills on one side and sets on the other just after Maghrib. In the scene's own units. */
export function sunAt(day: number): SkySpot {
  'worklet';
  const a = (Math.PI * (day + 0.1)) / 3.4;
  return { x: 164 - 122 * Math.cos(a), y: 226 - 146 * Math.sin(a) };
}
/** Then the moon rises, and is gone before the next day. */
export function moonAt(day: number): SkySpot {
  'worklet';
  const a = (Math.PI * (day - 3.35)) / 2;
  return { x: 164 - 112 * Math.cos(a), y: 226 - 146 * Math.sin(a) };
}
