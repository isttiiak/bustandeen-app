import type { QueryClient } from '@tanstack/react-query';

import { ownActions } from '@/features/moments/ownActions';
import { getCacheOwner, ownedKey, queryClient } from '@/lib/query';

import { carriedOver, QURAN_DOMAIN, summaryAsShown, type ReadVars } from './logic/writes';
import type { QuranSummary } from './types';
import { quranWrites } from './writesStore';

/** The last copy of another day, for a new day the server has not answered yet. */
export function lastSummary(qc: QueryClient, owner: string): QuranSummary | undefined {
  const [last] = qc
    .getQueryCache()
    .findAll({ queryKey: ownedKey(owner, QURAN_DOMAIN, 'summary') })
    .filter((q) => q.state.data !== undefined)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  return last && carriedOver(last.state.data as QuranSummary);
}

function goalMet(owner: string, day: string): boolean | undefined {
  const server =
    queryClient().getQueryData<QuranSummary>(ownedKey(owner, QURAN_DOMAIN, 'summary', day)) ??
    lastSummary(queryClient(), owner);
  const { ops, owner: of } = quranWrites().get();
  return server && summaryAsShown(server, day, of === owner ? ops : []).goalMet;
}

/** Saves what was just read or heard, then notes it for the small lights (Home and the Quran tab): the write comes first. */
export async function readAyat(vars: ReadVars, day: string): Promise<void> {
  const owner = getCacheOwner();
  const before = owner ? goalMet(owner, day) : undefined;
  const takeBack = ownActions.note('quran');
  try {
    await quranWrites().readAyat(vars, day);
  } catch (e) {
    takeBack();
    throw e;
  }
  if (owner && before === false && goalMet(owner, day)) ownActions.goalReached('quran', owner, day);
}
