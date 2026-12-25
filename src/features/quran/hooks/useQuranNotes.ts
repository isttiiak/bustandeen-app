import { useMemo } from 'react';

import { useCacheOwner, useOwnedQuery } from '@/lib/query';

import { fetchQuranNotes } from '../api/notes';
import { noteOpKey, notesAsShown, QURAN_DOMAIN } from '../logic/writes';
import type { QuranNote } from '../types';
import { useQuranWrites } from './useQuranSummary';

/**
 * The person's own notes, newest first, with the unsent ones among them. `data` is undefined until they are known: writing
 * then could replace a note nobody has seen. The copy on the phone is in the encrypted database (`src/sync/queryCache.ts`).
 */
export function useQuranNotes() {
  const owner = useCacheOwner();
  const query = useOwnedQuery<QuranNote[]>({
    domain: QURAN_DOMAIN,
    key: ['notes'],
    fetch: fetchQuranNotes,
    staleTime: 60_000,
  });
  const writes = useQuranWrites();
  const mine = writes.owner === owner && writes.ready ? writes : null;
  const server = query.data;
  const data = useMemo(
    () => server && notesAsShown(server, mine?.ops ?? [], mine?.refusedNotes ?? []),
    [server, mine]
  );
  const byAyah = useMemo(() => new Map((data ?? []).map((n) => [noteOpKey(n), n])), [data]);
  return { data, isError: query.isError, refetch: query.refetch, byAyah };
}
