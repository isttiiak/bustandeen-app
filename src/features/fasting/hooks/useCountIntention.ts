import { fastDate } from '@bustandeen/core';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/features/auth/store';
import {
  useExcuseReadSince,
  useFastExcused,
  useRayhanahExcuse,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';

import { intentionKept } from '../logic/page';
import { fastingWrites } from '../store';
import { useFastDayRule, useFastTimes } from './useFastDayRule';
import { useFastDay } from './useFastingWrites';

/**
 * Today's intention is counted once Maghrib has passed (web `FastingTracker`), whichever day is on screen: after Maghrib the
 * page opens on the next one. Once for a day, and never on a day that is hers (the day it ends too) or ḥarām, or before her
 * days are known. The log and her days must have been read after Maghrib: an older copy may miss that it was broken or
 * removed, or a period noted, on another device. Offline it waits, and "I completed it!" is offered.
 *
 * True while the intention waits for the person to say so.
 */
export function useCountIntention(now: Date): boolean {
  const signedIn = useAuth().status === 'signed_in';
  const today = fastDate(now);
  const { rule, open } = useFastDayRule(today);
  const times = useFastTimes(today);
  const day = useFastDay(today);
  const her = useRayhanahExcuse(today);
  const excusedPast = useFastExcused(now);
  const { read: herDaysRead, again: readHerDays } = useExcuseReadSince(times?.maghrib);

  const counted = useRef<string | null>(null);
  const log = signedIn ? (day.data ?? undefined) : undefined;
  const kept = intentionKept(log, today, times?.maghrib ?? null, now) ? log : undefined;
  const fresh = !day.isError && !!times && day.dataUpdatedAt > times.maghrib.getTime();
  const { refetch } = day;
  const readAgain = !!kept && !fresh;
  useEffect(() => {
    if (readAgain) void refetch();
  }, [readAgain, refetch]);
  const readHers = !!kept && !herDaysRead;
  useEffect(() => {
    if (readHers) readHerDays();
  }, [readHers, readHerDays]);
  const fastable = rule.level !== 'haram' && !open && !her.fast;
  const toCount =
    fresh && herDaysRead && !her.running && !her.prayers.length && !excusedPast(today) && fastable
      ? kept
      : undefined;
  useEffect(() => {
    if (!toCount || counted.current === toCount.date) return;
    counted.current = toCount.date;
    void fastingWrites()
      .logFast({
        date: toCount.date,
        category: toCount.category,
        voluntaryKind: toCount.voluntaryKind,
        vowId: toCount.vowId,
        status: 'completed',
        hijri: toCount.hijri,
        note: toCount.note,
      })
      .catch((e: unknown) =>
        console.error('Fast not queued', e instanceof Error ? e.name : 'unknown')
      );
  }, [toCount]);

  return !!kept && !toCount && fastable && !(day.isFetching && day.failureCount === 0);
}
