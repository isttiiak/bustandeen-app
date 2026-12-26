/** The three ways āyāt are counted. They share the daily goal and nothing else. */
export type QuranTrack = 'khatam' | 'read' | 'listen';

export interface QuranBookmark {
  surah: number;
  ayah: number;
}

/** The person's own words on an āyah (`GET /api/quran/notes`). Private. */
export interface QuranNote {
  surah: number;
  ayah: number;
  text: string;
  writtenAt: string;
  /** The server could not open the stored text: it is kept there, not shown. */
  unreadable?: boolean;
  /** The app's own: not in the account. `full`: because the account has as many notes as it can. */
  refused?: 'full' | 'other';
}

/** `GET /api/quran/summary` (web `hooks/useQuran.ts`), without the fields the app does not use. */
export interface QuranSummary {
  profile: {
    /** 0 is no goal. */
    dailyGoalAyat: number;
    /** Āyāt of this khatam read in order: 0 to 6235. */
    currentAyah: number;
    khatmCount: number;
    /** Null: no khatam started. */
    khatamStartedAt: string | null;
    /** Where each surah was left, `{ "2": 255 }`. */
    readerPos: Record<string, number>;
    /** [first, furthest] āyah of the reading each place belongs to. */
    readerReach: Record<string, number[]>;
    sessionDetails: boolean;
    /** Ids of duas from the Quran (`content/quran/special`), oldest first. Absent in a copy an older app left on the phone. */
    savedDuas?: string[];
  };
  todayAyat: number;
  todayByTrack: Record<QuranTrack, number>;
  khatam: { last30Ayat: number; activeDays30: number; pace: number | null };
  goalMet: boolean;
  streak: number;
  bestStreak: number;
  last7: { date: string; units: number }[];
  estDaysToKhatm: number | null;
  /** Newest first. */
  bookmarks: QuranBookmark[];
  /** The app's own, never from the server: khatam āyāt read ahead of a gap, as ranges (`logic/ayahRanges.ts`). */
  khatamAhead?: number[];
}
