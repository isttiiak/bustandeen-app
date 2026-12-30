import { getUserTimezoneOffset } from '@bustandeen/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { fetchBestStreak } from '@/features/zikr/api/account';
import { counterDay } from '@/lib/days';
import { ownedKey, useOwnedQuery } from '@/lib/query';

import {
  fetchDetails,
  saveAvatar,
  saveDetails,
  type DetailsPatch,
  type ProfileDetails,
} from '../api/details';
import type { AvatarId } from '../content/avatars';

const DOMAIN = 'profile';
const detailsKey = (uid: string) => ownedKey(uid, DOMAIN, 'details');

/** The rest of the profile, read again each time its page opens; offline the last answer. */
export const useProfileDetails = (enabled: boolean) =>
  useOwnedQuery<ProfileDetails>({ domain: DOMAIN, key: ['details'], fetch: fetchDetails, enabled });

/** The longest zikr streak of the account, on its counter day; null when the server does not say. */
export function useBestStreak(enabled: boolean): number | null {
  const today = counterDay(new Date());
  const { data } = useOwnedQuery<number | null>({
    domain: DOMAIN,
    key: ['bestStreak', today],
    fetch: (uid) => fetchBestStreak(uid, today, getUserTimezoneOffset()),
    staleTime: 60_000,
    enabled,
  });
  return data ?? null;
}

/** Fails at once when offline, so the page can say so (as `useSaveName`). An answer that was on its way when the change was
 *  saved is dropped: it may hold the old value. */
function useSave<T>(
  uid: string,
  save: (value: T) => Promise<boolean>,
  shown: (value: T) => Partial<ProfileDetails>
) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (value: T) => {
      if (!(await save(value))) return;
      await qc.cancelQueries({ queryKey: detailsKey(uid) });
      qc.setQueryData<ProfileDetails>(detailsKey(uid), (old) => old && { ...old, ...shown(value) });
    },
  });
}

export const useSaveDetails = (uid: string) =>
  useSave<DetailsPatch>(
    uid,
    (patch) => saveDetails(uid, patch),
    (patch) => patch
  );

export const useSaveAvatar = (uid: string) =>
  useSave<AvatarId | null>(
    uid,
    (avatar) => saveAvatar(uid, avatar),
    (avatar) => (avatar ? { photo: false } : {})
  );
