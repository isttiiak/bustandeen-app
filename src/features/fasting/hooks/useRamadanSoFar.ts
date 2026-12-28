import { fastDate, type RamadanWindow } from '@bustandeen/core';

import { useAuth } from '@/features/auth/store';

import { logsByDate } from '../logic/page';
import { daysWhere, ramadanFasts } from '../logic/ramadan';
import type { FastingLog } from '../types';
import { useFastHistory, useFastingWrites, useTarawihShown } from './useFastingWrites';

/** The month's fasts and tarawih nights so far, counted as on the Ramadan page, with the person's unsent taps. Null until
 *  they are read; a guest has none. `todayLog`: today's fast as the card already has it. */
export function useRamadanSoFar(
  month: RamadanWindow | null,
  now: Date,
  todayLog: FastingLog | undefined
): { fasted: number | null; tarawih: number | null } {
  const signedIn = useAuth().status === 'signed_in';
  const today = fastDate(now);
  const { ops } = useFastingWrites();
  const history = useFastHistory(90, !!month, now);
  const nights = useTarawihShown(!!month);
  if (!signedIn) return { fasted: 0, tarawih: 0 };
  if (!month) return { fasted: null, tarawih: null };
  const logs = logsByDate(undefined, history.data, ops, today);
  const fasts = ramadanFasts(month, (d) => (d === today ? todayLog : logs[d]));
  const prayed = new Set(nights.data);
  return {
    fasted: history.data ? [...fasts.values()].filter((s) => s === 'completed').length : null,
    tarawih: nights.data ? daysWhere(month, (d) => prayed.has(d)).length : null,
  };
}
