import { useEffect } from 'react';

import { readAccount } from '../api/verify';
import { savedProfile } from '../profile';
import type { AuthStore } from '../store';

/** Reads the profile again when its page opens: what was just changed on the website, and the day the account was made, which
 *  the answer to a sign-in leaves out. Offline the saved one stays. */
export function useFreshProfile(store: AuthStore, uid: string, verified: boolean): void {
  useEffect(() => {
    if (!verified) return;
    let open = true;
    const before = savedProfile();
    let looked = false;
    const stillMe = () => {
      const { status, user } = store.get();
      if (!open || status !== 'signed_in' || user?.uid !== uid) return false;
      if (looked) return true;
      looked = true;
      // A name or gender saved here while the server was answering is newer than its answer.
      return savedProfile() === before;
    };
    readAccount(uid, stillMe).catch(() => undefined);
    return () => {
      open = false;
    };
  }, [store, uid, verified]);
}
