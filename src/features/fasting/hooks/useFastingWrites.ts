import { fastDate } from '@bustandeen/core';
import { useMemo, useSyncExternalStore } from 'react';

import { historyAsShown, logAsShown, tarawihAsShown } from '../logic/writes';
import { fastingWrites, type FastingWrites, type FastingWritesState } from '../store';
import { historySpan, useFastingHistory, useFastingLog, useTarawihNights } from './useFastingReads';

// The screen's side of the fasting writes (P7-04): what is waiting, and the reads as the person should see them.

/** Unsent ops, the "could not be saved" count and the ḥarām refusals. Starts the store on first use. */
export function useFastingWrites(writes: FastingWrites = fastingWrites()): FastingWritesState {
  return useSyncExternalStore(writes.subscribe, writes.get);
}

/** One fast date's log with the person's unsent change laid over it. */
export function useFastDay(date: string, writes: FastingWrites = fastingWrites()) {
  const query = useFastingLog(date);
  const { ops } = useFastingWrites(writes);
  const data = useMemo(() => logAsShown(query.data, date, ops), [query.data, date, ops]);
  return { ...query, data };
}

/** The history with the person's unsent logs and clears laid over it. */
export function useFastHistory(
  days = 365,
  enabled = true,
  now: Date = new Date(),
  writes: FastingWrites = fastingWrites()
) {
  const query = useFastingHistory(days, enabled, now);
  const { ops } = useFastingWrites(writes);
  const today = fastDate(now);
  const data = useMemo(() => {
    const { from, to } = historySpan(days, today);
    return historyAsShown(query.data, ops, from, to);
  }, [query.data, ops, days, today]);
  return { ...query, data };
}

/** The tarawih nights with the person's unsent marks laid over them. */
export function useTarawihShown(enabled = true, writes: FastingWrites = fastingWrites()) {
  const query = useTarawihNights(enabled);
  const { ops } = useFastingWrites(writes);
  const data = useMemo(() => tarawihAsShown(query.data, ops), [query.data, ops]);
  return { ...query, data };
}
