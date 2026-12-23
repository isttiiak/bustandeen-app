import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ownedKey, useCacheOwner } from '@/lib/query';

import { setQadaOwed } from '../api/fasting';
import { FASTING_DOMAIN } from '../logic/writes';

/** Set how many Ramadan fasts are owed (web `useUpdateFastingProfile`). Online only: an absolute count must not land
 *  after a later change made on the website. */
export function useQadaOwedEdit() {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (count: number) => {
      if (!owner) throw new Error('No account for this write');
      return setQadaOwed(owner, count);
    },
    onSuccess: () =>
      owner
        ? qc.invalidateQueries({ queryKey: ownedKey(owner, FASTING_DOMAIN, 'summary') })
        : undefined,
  });
}
