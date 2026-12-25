import type { AyahSpot } from '@/content/quran/text';

export type HifzState = 'new' | 'learning' | 'consolidating' | 'solid';
export type HifzResult = 'easy' | 'hesitant' | 'forgot';

/** An āyah to revise. The server decides its state and its next day; the phone never does. */
export interface HifzEntry extends AyahSpot {
  state: HifzState;
  dueDate: string;
}

export interface HifzTargets {
  /** 0 is no target. */
  dailyNewTarget: number;
  dailyRevisionTarget: number;
}

/** `GET /api/hifz/summary` and `/queue` of one day together (web `hooks/useHifz.ts`), without the fields the app does not
 *  use. */
export interface HifzDay {
  targets: HifzTargets;
  today: { newCount: number; revisionCount: number };
  streak: number;
  totals: Record<HifzState | 'total', number>;
  /** The surahs begun, in order: how many āyāt are in the list, and how many of them are solid. */
  surahs: { surah: number; memorised: number; solid: number }[];
  /** Oldest first. */
  due: HifzEntry[];
  /** The āyah "Start memorising" adds; null when the whole muṣḥaf is in the list. */
  nextNew: AyahSpot | null;
}
