import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import { subscribeDayStart } from '@/features/settings/dayStart';
import { counterDay } from '@/lib/days';
import { ownedKey, useCacheOwner, useOwnedQuery } from '@/lib/query';

import { fetchQuranSummary } from '../api/summary';
import { carriedOver, QURAN_DOMAIN, summaryAsShown } from '../logic/writes';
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
    let server = query.data;
    if (!server && owner) {
      // A new day and no answer for it yet: the last copy of another day.
      const [last] = qc
        .getQueryCache()
        .findAll({ queryKey: ownedKey(owner, QURAN_DOMAIN, 'summary') })
        .filter((q) => q.state.data !== undefined)
        .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
      if (last) server = carriedOver(last.state.data as QuranSummary);
    }
    return server && summaryAsShown(server, today, ops);
  }, [query.data, owner, qc, ops, today]);
  return { ...query, data };
}
