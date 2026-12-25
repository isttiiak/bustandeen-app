import { useSyncExternalStore } from 'react';

import { subscribeDayStart } from '@/features/settings/dayStart';
import { counterDay } from '@/lib/days';
import { useOwnedQuery } from '@/lib/query';

import { fetchListened, type ListenedSession } from '../api/listened';
import { QURAN_DOMAIN } from '../logic/writes';
import { useQuranWrites } from './useQuranSummary';

/** The whole day's listening over every surah (web `ListenedToday`): earlier visits, on this phone or elsewhere, and this one.
 *  Null while it is not known. */
export function useListenedToday(
  thisVisitSec: number,
  isOwn: (sessionId: string) => boolean
): number | null {
  const today = useSyncExternalStore(subscribeDayStart, () => counterDay(new Date()));
  const { data } = useOwnedQuery<ListenedSession[]>({
    domain: QURAN_DOMAIN,
    key: ['listened', today],
    fetch: (uid) => fetchListened(uid, today),
    staleTime: 0,
  });
  const { ops } = useQuranWrites();
  if (!data) return null;
  const all = new Map(data.map((s) => [s.id, s.sec]));
  for (const op of ops) {
    if (op.kind !== 'session' || op.body.source !== 'listen' || op.body.date !== today) continue;
    all.set(op.body.clientSessionId, op.body.activeDurationSec);
  }
  let sec = thisVisitSec;
  for (const [id, s] of all) if (!isOwn(id)) sec += s;
  return sec;
}
