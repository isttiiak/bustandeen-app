import { juzOf, type AyahSpot } from '@/content/quran/text';

import type { QuranSummary } from '../types';
import { ayahAt, TOTAL_AYAT } from './ayahRanges';

/** The next āyah of the khatam, and how far it has come (web `pages/QuranKhatam.tsx`). */
export interface KhatamAt {
  /** The journey is opt-in: it exists once the person began it. */
  started: boolean;
  next: AyahSpot;
  juz: number;
  /** Āyāt read in order, of 6,236. */
  read: number;
  /** 0 to 100, with one decimal. */
  percent: number;
}

export function khatamAt({ khatamStartedAt, currentAyah }: QuranSummary['profile']): KhatamAt {
  const next = ayahAt(currentAyah);
  return {
    started: khatamStartedAt !== null || currentAyah > 0,
    next,
    juz: juzOf(next.surah, next.ayah),
    read: currentAyah,
    percent: Number(((currentAyah / TOTAL_AYAT) * 100).toFixed(1)),
  };
}

/** Goals to pick from (web `QuranSettings`); any other number can be typed. 0 is no goal. */
export const GOAL_PRESETS = [0, 1, 3, 5, 10, 20] as const;

/** What a guest sees: nothing read, nothing set (web `GUEST_QURAN_SUMMARY`). */
export const GUEST_SUMMARY: QuranSummary = {
  profile: {
    dailyGoalAyat: 0,
    currentAyah: 0,
    khatmCount: 0,
    khatamStartedAt: null,
    readerPos: {},
    readerReach: {},
    sessionDetails: true,
  },
  todayAyat: 0,
  todayByTrack: { khatam: 0, read: 0, listen: 0 },
  khatam: { last30Ayat: 0, activeDays30: 0, pace: null },
  goalMet: false,
  streak: 0,
  bestStreak: 0,
  last7: [],
  estDaysToKhatm: null,
  bookmarks: [],
};
