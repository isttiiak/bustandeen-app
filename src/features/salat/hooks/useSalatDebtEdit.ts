import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ownedKey, useCacheOwner } from '@/lib/query';

import { resetSalatDebt, setSalatDebt, setSalatDebtCounting } from '../api/salat';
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

/** "Count kaza debt" (web `useSetSalatDebtCounting`): the answer is merged into the cached debt, and the logs and
 *  debt history are read again, since turning it off shows past unmarked prayers as not logged at once. */
export function useSalatDebtCounting() {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => {
      if (!owner) throw new Error('No account for this write');
      return setSalatDebtCounting(owner, on);
    },
    onSuccess: (debt) => {
      if (!owner) return;
      qc.setQueryData<SalatDebt>(ownedKey(owner, SALAT_DOMAIN, 'debt'), (old) =>
        old ? { ...old, ...debt } : debt
      );
      for (const part of ['log', 'debtHistory', 'debtUnits'])
        void qc.invalidateQueries({ queryKey: ownedKey(owner, SALAT_DOMAIN, part) });
    },
  });
}

/** Reset the kaza debt (web `useResetSalatDebt`): every count to 0, counting fresh from today. */
export function useResetSalatDebt() {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!owner) throw new Error('No account for this write');
      return resetSalatDebt(owner, salatToday());
    },
    onSuccess: (debt) => {
      if (!owner) return;
      qc.setQueryData<SalatDebt>(ownedKey(owner, SALAT_DOMAIN, 'debt'), debt);
      void qc.invalidateQueries({ queryKey: ownedKey(owner, SALAT_DOMAIN, 'debtHistory') });
      // The reset tracker (Journey) lists every Kaza debt reset (web `useResetSalatDebt`).
      void qc.invalidateQueries({ queryKey: ownedKey(owner, SALAT_DOMAIN, 'statsResets') });
    },
  });
}
