// Her record as her own page shows it (web `hooks/useCycle.ts` `CycleSummary`). Only what the first part uses: notes, moods,
// body numbers and sharing are dropped on arrival (D56).

export type School = 'hanafi' | 'majority';
export type EpisodeType = 'hayd' | 'nifas';

/** Where in the day it happened: in a prayer's time, or after sunrise and before Dhuhr. Never a clock time. */
export const MOMENT_SLOTS = ['fajr', 'morning', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type MomentSlot = (typeof MOMENT_SLOTS)[number];

/** Before or after which salat it began. */
export interface StartMark {
  slot: MomentSlot;
  /** Had she already prayed that prayer? */
  prayed?: boolean | null;
  /** Majority: had at least one rak'ah's time passed before it began? */
  enough?: boolean | null;
}

/** Before or after which salat it ended. */
export interface EndMark {
  slot: MomentSlot;
  /** Was enough time left in that prayer's time? */
  enough?: boolean | null;
}

export interface CycleLog {
  /** Null while the period is only on this phone: it cannot be corrected or deleted before it is sent. */
  id: string | null;
  type: EpisodeType;
  startDate: string;
  endDate: string | null;
  startMark: StartMark | null;
  endMark: EndMark | null;
  /** Her choice past the longest days: prayers and fasts are open after this day. */
  lastExcusedDay: string | null;
  /** A change to it waits to be sent. */
  waiting: boolean;
}

export interface CycleActive {
  type: EpisodeType;
  startDate: string;
  /** Today included. */
  dayCount: number;
  maxDays: number;
  beyondMax: boolean;
  lastExcusedDay: string | null;
  /** The day she last answered "yes" to "Is it still going?". */
  stillGoingOn: string | null;
  waiting: boolean;
}

/** She said on the website or here that she is expecting. It changes no prayer and no fast. */
export interface Pregnancy {
  dueDate: string | null;
}

/** The server's estimate of the next period, from the periods that have ended. */
export interface Prediction {
  nextStart: string;
  /** Between two starts. */
  cycleDays: number;
  /** How many of her own cycles it rests on; 0: only one period is known, and 28 days were assumed. */
  basedOn: number;
}

export interface CycleRecord {
  /** Null: none, or a change that waits would alter it. */
  prediction: Prediction | null;
  /** Null: not expecting. Her page then offers no start of a period. */
  pregnancy: Pregnancy | null;
  active: CycleActive | null;
  school: School;
  /** False: she was never asked, so she is asked before a period is saved. Never taken as a choice. */
  schoolChosen: boolean;
  /** The server's average length of a period, for "Is it still going?" when none has ended yet. */
  avgPeriodDays: number;
  /** Newest first. */
  logs: CycleLog[];
}
