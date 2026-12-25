import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { subscribeDayStart } from '@/features/settings/dayStart';
import { counterDay } from '@/lib/days';
import { ownedKey, useCacheOwner, useOwnedQuery } from '@/lib/query';
import { useToast } from '@/ui/Overlays';

import { fetchHifz } from '../api/hifz';
import { carriedOver, HIFZ_DOMAIN, hifzAsShown } from '../logic/writes';
import type { HifzDay } from '../types';
import { hifzWrites } from '../writesStore';

const NOTHING_UNSENT = [] as const;

/** The signed-in account's memorisation on its counter day (CLAUDE.md rule 5), with its unsent writes laid over it. Without a
 *  connection, the copy saved on the phone. A guest makes no request. */
export function useHifz(now: Date = new Date()) {
  const today = useSyncExternalStore(subscribeDayStart, () => counterDay(now));
  const owner = useCacheOwner();
  const qc = useQueryClient();
  const query = useOwnedQuery<HifzDay>({
    domain: HIFZ_DOMAIN,
    key: ['day', today],
    fetch: (uid) => fetchHifz(uid, today),
    staleTime: 30_000,
  });
  const store = hifzWrites();
  const writes = useSyncExternalStore(store.subscribe, store.get);
  const mine = writes.owner === owner ? writes : null;
  const ops = mine?.ops ?? NOTHING_UNSENT;
  const data = useMemo(() => {
    let server = query.data;
    if (!server && owner) {
      // A new day and no answer for it yet: the last copy of another day.
      const [last] = qc
        .getQueryCache()
        .findAll({ queryKey: ownedKey(owner, HIFZ_DOMAIN, 'day') })
        .filter((q) => q.state.data !== undefined)
        .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
      if (last) server = carriedOver(last.state.data as HifzDay);
    }
    return server && hifzAsShown(server, today, ops);
  }, [query.data, owner, qc, ops, today]);
  return { data, isError: query.isError, waitingReviews: mine?.waitingReviews ?? 0 };
}

/** Tells the person, once, that something they did earlier did not go through. */
export function useHifzDropped(): void {
  const { t } = useTranslation();
  const { show } = useToast();
  const store = hifzWrites();
  const { dropped } = useSyncExternalStore(store.subscribe, store.get);
  useEffect(() => {
    if (dropped === 0) return;
    store.clearDropped();
    show(t('app.signOut.refused'), 'warning');
  }, [dropped, store, show, t]);
}
