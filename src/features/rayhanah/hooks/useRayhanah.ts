import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import { ApiError } from '@/lib/api/errors';
import { useCacheOwner } from '@/lib/query';

import { deleteLog, editLog, setPregnancy, type LogEdit } from '../api/record';
import { recordAsShown } from '../logic/writes';
import { cycleWrites, refreshAfterCycleChange, type CycleWrites } from '../store';
import type { CycleRecord } from '../types';
import { newestSaved, useExcuseRead } from './useRayhanahExcuse';

// Her own page's side (P8-03): her record with her waiting changes laid over it, and the corrections that need a connection.

export const useCycleWrites = (writes: CycleWrites = cycleWrites()) =>
  useSyncExternalStore(writes.subscribe, writes.get);

export interface Rayhanah {
  female: boolean;
  /** The prayer date: the day her page counts to. */
  today: string;
  /** Undefined until her days have been read once on this phone. */
  record: CycleRecord | undefined;
  /** The last read failed: she may be offline, and what is shown may be older. */
  failed: boolean;
  /** Changes not yet on the server. */
  waiting: number;
  /** Changes the server refused, not yet seen by her. */
  dropped: number;
  again: () => void;
}

/** Offline on a later day the newest saved answer stands in, whatever its age: her page says that it is offline. */
export function useRayhanah(writes: CycleWrites = cycleWrites()): Rayhanah {
  const { female, today, data, isError, refetch } = useExcuseRead();
  const owner = useCacheOwner();
  const client = useQueryClient();
  const { ops, dropped } = useCycleWrites(writes);
  const saved = data ?? (female && owner ? newestSaved(client, owner) : undefined);
  const base = female ? saved?.record : undefined;
  const record = useMemo(() => base && recordAsShown(base, ops, today), [base, ops, today]);
  return {
    female,
    today,
    record,
    failed: isError,
    waiting: ops.length,
    dropped,
    again: () => void refetch(),
  };
}

/** Correct, reopen or delete a period: online only in this part (owner, 2026-12-28), after what still waits. */
export function useCycleEdit(writes: CycleWrites = cycleWrites()) {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: string; edit: LogEdit | 'delete' }) => {
      if (!owner) throw new ApiError({ kind: 'signed_out' });
      if (!(await writes.sendFirst())) throw new ApiError({ kind: 'network' });
      await (vars.edit === 'delete'
        ? deleteLog(owner, vars.id)
        : editLog(owner, vars.id, vars.edit));
    },
    // Also after an error: the change may have been made and only its answer lost.
    onSettled: () => {
      if (owner) refreshAfterCycleChange(qc, owner);
    },
  });
}

/** Pregnancy mode on (with the expected date) or off (null): online only, as a correction. */
export function useSetPregnancy() {
  const owner = useCacheOwner();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dueDate: string | null) => {
      if (!owner) throw new ApiError({ kind: 'signed_out' });
      await setPregnancy(owner, dueDate);
    },
    onSettled: () => {
      if (owner) refreshAfterCycleChange(qc, owner);
    },
  });
}
