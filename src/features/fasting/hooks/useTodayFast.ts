import { fastDate } from '@bustandeen/core';

import { useAuth } from '@/features/auth/store';
import {
  useDiscreet,
  useFastExcused,
  useRayhanahExcuse,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';

import { isFastingDay } from '../logic/quick';
import type { FastingLog } from '../types';
import { useFastDayRule } from './useFastDayRule';
import { useFastDay } from './useFastingWrites';

/** Today's fast for Home: its fast date, the day's rules, the log as the person should see it, and whether it is a
 *  fasting day. Her days are worked out on screen only (rule 7). */
export function useTodayFast(now: Date) {
  const signedIn = useAuth().status === 'signed_in';
  const today = fastDate(now);
  const { hijri, rule, open } = useFastDayRule(today);
  const day = useFastDay(today);
  const log: FastingLog | undefined = signedIn ? (day.data ?? undefined) : undefined;
  const running = useRayhanahExcuse(today).running;
  const past = useFastExcused(now);
  const discreet = useDiscreet();
  const excused = signedIn && (running || (!log && past(today)));
  return {
    signedIn,
    today,
    hijri,
    rule,
    open,
    log,
    excused,
    discreet,
    // Until the day is read a tap could overwrite its log. A failed read (offline) is not waited for.
    reading: signedIn && day.isLoading && day.failureCount === 0 && !log,
    // The hero's plain suhoor and iftar line is for a day known to be one; the card gives an open day's times.
    fasting: !open && isFastingDay(log, rule.level, excused),
  };
}

export type TodayFast = ReturnType<typeof useTodayFast>;
