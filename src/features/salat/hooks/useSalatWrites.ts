import { useMemo, useSyncExternalStore } from 'react';

import { applySalatOps, applyTahajjudOps } from '../logic/writes';
import { salatWrites, type SalatWrites, type SalatWritesState } from '../store';
import { useSalatLog, useTahajjud } from './useSalatReads';

// The screen's side of the salat writes (P4-04): what is waiting, and the day as the person should see it.

/** Unsent ops and the "could not be saved" count. Starts the store on first use. */
export function useSalatWrites(writes: SalatWrites = salatWrites()): SalatWritesState {
  return useSyncExternalStore(writes.subscribe, writes.get);
}

/** One prayer date's log as the person should see it: the server's copy (or an empty day) with their unsent
 *  changes laid over it. */
export function useSalatDayLog(date: string, writes: SalatWrites = salatWrites()) {
  const query = useSalatLog(date);
  const { ops } = useSalatWrites(writes);
  const data = useMemo(
    () => (query.data ? applySalatOps(query.data, ops) : query.data),
    [query.data, ops]
  );
  return { ...query, data };
}

/** One night's Tahajjud as the person should see it: the server's answer with their unsent change laid over it. */
export function useTahajjudNight(night: string, writes: SalatWrites = salatWrites()) {
  const query = useTahajjud(night);
  const { ops } = useSalatWrites(writes);
  const data = useMemo(() => applyTahajjudOps(query.data, night, ops), [query.data, night, ops]);
  return { ...query, data };
}
