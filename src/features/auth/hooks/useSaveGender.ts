import { useMutation } from '@tanstack/react-query';

import { saveGender } from '../api/gender';
import type { Gender } from '../profile';

/** Fails at once when offline, so the card can say so (web `useSetGender`). */
export function useSaveGender(uid: string) {
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (gender: Gender) => saveGender(uid, gender),
  });
}
