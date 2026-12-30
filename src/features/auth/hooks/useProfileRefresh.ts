import { useEffect } from 'react';
import { AppState } from 'react-native';

import { readAccount } from '../api/verify';
import { authStore } from '../store';

/** On return to the app, not more often than this. */
export const PROFILE_AGAIN_MS = 5 * 60_000;

/** Name, gender, Hijri choice and day start are read at sign-in and app start. An app left open for days would keep the old ones
 *  after a change on the website, so they are read again on return. Mount once at the root. */
export function useProfileRefresh(): void {
  useEffect(() => {
    let last = Date.now();
    const sub = AppState.addEventListener('change', (state) => {
      const { status, user, verified } = authStore().get();
      if (state !== 'active' || status !== 'signed_in' || !verified || !user) return;
      if (Date.now() - last < PROFILE_AGAIN_MS) return;
      last = Date.now();
      const stillMe = () => {
        const now = authStore().get();
        return now.status === 'signed_in' && now.user?.uid === user.uid;
      };
      // Offline: the next return asks again.
      readAccount(user.uid, stillMe).catch(() => {
        last = 0;
      });
    });
    return () => sub.remove();
  }, []);
}
