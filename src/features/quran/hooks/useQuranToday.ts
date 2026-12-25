import { useQuranSummary } from './useQuranSummary';

export interface QuranToday {
  /** Āyāt read on the counter day. */
  ayat: number;
  /** The daily goal; 0 is none. */
  goal: number;
}

/** Today's reading of the signed-in account, for the Ramadan page. */
export function useQuranToday(now?: Date): { data: QuranToday | undefined } {
  const { data } = useQuranSummary(now);
  return { data: data && { ayat: data.todayAyat, goal: data.profile.dailyGoalAyat } };
}
