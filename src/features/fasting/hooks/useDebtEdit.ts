import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ownedKey, useCacheOwner } from '@/lib/query';

import { addVow, deleteVow, setKaffarah } from '../api/fasting';
import { FASTING_DOMAIN } from '../logic/writes';
import type { KaffarahProfile } from '../types';

export type DebtEdit =
  | { kind: 'kaffarah'; kaffarah: KaffarahProfile }
  | { kind: 'addVow'; title: string; targetDays: number }
  | { kind: 'deleteVow'; id: string };

/** Set up or stop a kaffarah, add or delete a vow (web `useUpdateFastingProfile`, `useAddVow`, `useDeleteVow`). Online
 *  only, like the owed count. */
export function useDebtEdit() {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  const refresh = () =>
    owner
      ? qc.invalidateQueries({ queryKey: ownedKey(owner, FASTING_DOMAIN, 'summary') })
      : undefined;
  return useMutation({
    mutationFn: (e: DebtEdit) => {
      if (!owner) throw new Error('No account for this write');
      if (e.kind === 'addVow')
        return addVow(owner, { title: e.title.trim(), targetDays: e.targetDays });
      if (e.kind === 'deleteVow') return deleteVow(owner, e.id);
      return setKaffarah(owner, e.kaffarah);
    },
    onSuccess: refresh,
    // An answer that was lost may still have been saved. Not waited for: offline it would hold back the error.
    onError: () => void refresh(),
  });
}
