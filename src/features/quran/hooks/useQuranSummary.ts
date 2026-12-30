import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import { subscribeDayStart } from '@/features/settings/dayStart';
import { counterDay } from '@/lib/days';
import { useCacheOwner, useOwnedQuery } from '@/lib/query';

import { fetchQuranSummary } from '../api/summary';
import { QURAN_DOMAIN, summaryAsShown } from '../logic/writes';
import { lastSummary } from '../readAyat';
import type { QuranSummary } from '../types';
import { quranWrites } from '../writesStore';

const NOTHING_UNSENT = [] as const;

export function useQuranWrites() {
  const writes = quranWrites();
  return useSyncExternalStore(writes.subscribe, writes.get);
}

/** Goal, streak, khatam, places and bookmarks of the signed-in account on its counter day (CLAUDE.md rule 5), with its
 *  unsent writes laid over them. Without a connection, the copy saved on the phone. A guest makes no request. */
export function useQuranSummary(now: Date = new Date()) {
  const today = useSyncExternalStore(subscribeDayStart, () => counterDay(now));
  const owner = useCacheOwner();
  const qc = useQueryClient();
  const query = useOwnedQuery<QuranSummary>({
    domain: QURAN_DOMAIN,
    key: ['summary', today],
    fetch: (uid) => fetchQuranSummary(uid, today),
    staleTime: 60_000,
  });
  const writes = useQuranWrites();
  const ops = writes.owner === owner ? writes.ops : NOTHING_UNSENT;
  const data = useMemo(() => {
    const server = query.data ?? (owner ? lastSummary(qc, owner) : undefined);
    return server && summaryAsShown(server, today, ops);
  }, [query.data, owner, qc, ops, today]);
  return { ...query, data };
}
