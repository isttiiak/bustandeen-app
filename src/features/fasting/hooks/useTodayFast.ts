import { fastDate } from '@bustandeen/core';

import { useAuth } from '@/features/auth/store';
import {
  useDiscreet,
  useFastExcused,
  useRayhanahExcuse,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';

import { useDrawnFast } from '../drawnFast';
import { isFastingDay } from '../logic/quick';
import type { FastingLog } from '../types';
import { shownFastDay, useFastDayRule } from './useFastDayRule';
import { useFastDay } from './useFastingWrites';

/** Today's fast for Home: its fast date, the day's rules, the log as the person should see it, and whether it is a
 *  fasting day. Her days are worked out on screen only (rule 7). */
export function useTodayFast(now: Date, date?: string) {
  const signedIn = useAuth().status === 'signed_in';
  const today = date ?? fastDate(now);
  const { hijri, rule, open } = useFastDayRule(today);
  const day = useFastDay(today);
  const saved: FastingLog | undefined = signedIn ? (day.data ?? undefined) : undefined;
  const { fast } = useRayhanahExcuse(today);
  const past = useFastExcused(now);
  const discreet = useDiscreet();
  const excused = signedIn && (fast || (!saved && past(today)));
  // Her day in discreet mode: the log as her taps drew it. It is never saved.
  const log = useDrawnFast(today, excused && discreet, saved);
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
    reading: signedIn && day.isLoading && day.failureCount === 0 && !saved,
    // The hero's plain suhoor and iftar line is for a day known to be one; the card gives an open day's times.
    // In discreet mode a day of Ramadan without it would be a hint; the Ramadan page keeps its times too.
    fasting: !open && isFastingDay(log, rule.level, excused && !discreet),
  };
}

export type TodayFast = ReturnType<typeof useTodayFast> & {
  /** The fast of tomorrow: today's Maghrib has passed. */
  tomorrow?: boolean;
};

/** The fast Home's card asks about: today's, and after Maghrib the next one. A day of Ramadan, and one with a rule or an open
 *  moon, keeps today's until the day itself changes, as its words are about today. */
export function useCardFast(now: Date, today: TodayFast): TodayFast {
  const day = shownFastDay(now);
  const next = useTodayFast(now, day);
  const plain = (f: TodayFast) => f.rule.level === 'normal' && !f.open;
  return day !== today.today && plain(today) && plain(next) ? { ...next, tomorrow: true } : today;
}
