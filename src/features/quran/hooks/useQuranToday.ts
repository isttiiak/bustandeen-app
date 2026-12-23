import { counterDay } from '@/lib/days';
import { useOwnedQuery } from '@/lib/query';

import { fetchQuranToday, type QuranToday } from '../api/summary';

/** Today's reading of the signed-in account, by the counter day (CLAUDE.md rule 5). A guest makes no request. */
export function useQuranToday(now: Date = new Date()) {
  const today = counterDay(now);
  return useOwnedQuery<QuranToday>({
    domain: 'quran',
    key: ['today', today],
    fetch: (uid) => fetchQuranToday(uid, today),
    staleTime: 60_000,
  });
}
