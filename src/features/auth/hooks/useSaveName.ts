import { useMutation } from '@tanstack/react-query';

import { saveName } from '../api/name';

/** Fails at once when offline, so the sheet can say so (as `useSaveGender`). */
export function useSaveName(uid: string) {
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (name: string) => saveName(uid, name),
  });
}
