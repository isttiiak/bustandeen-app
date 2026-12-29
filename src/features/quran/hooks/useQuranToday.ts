import { khatamAt } from '../logic/khatam';
import { useQuranSummary } from './useQuranSummary';

export interface QuranToday {
  /** Āyāt read on the counter day. */
  ayat: number;
  /** The daily goal; 0 is none. */
  goal: number;
  /** The khatam's āyāt read in order, and how many of them today. Null when none has begun. */
  khatam: { read: number; today: number } | null;
}

/** Today's reading of the signed-in account, for the Ramadan page. */
export function useQuranToday(now?: Date): { data: QuranToday | undefined } {
  const { data } = useQuranSummary(now);
  if (!data) return { data: undefined };
  const at = khatamAt(data.profile);
  return {
    data: {
      ayat: data.todayAyat,
      goal: data.profile.dailyGoalAyat,
      khatam: at.started ? { read: at.read, today: data.todayByTrack.khatam } : null,
    },
  };
}
