import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ownedKey, useCacheOwner } from '@/lib/query';

import { setSalatDebt } from '../api/salat';
import { salatToday } from '../logic/salatDay';
import { SALAT_DOMAIN } from '../logic/writes';
import type { PrayerId, SalatDebt } from '../types';

/** Set one prayer's owed count (web `useSetSalatDebt`): the answer replaces the cached debt. */
export function useSalatDebtEdit() {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { prayer: PrayerId; count: number }) => {
      if (!owner) throw new Error('No account for this write');
      return setSalatDebt(owner, { ...vars, date: salatToday() });
    },
    onSuccess: (debt) => {
      if (!owner) return;
      qc.setQueryData<SalatDebt>(ownedKey(owner, SALAT_DOMAIN, 'debt'), debt);
      void qc.invalidateQueries({ queryKey: ownedKey(owner, SALAT_DOMAIN, 'debtHistory') });
    },
  });
}
