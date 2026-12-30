import { useEffect, useState } from 'react';

import { subscribeAppOutbox } from '@/sync/appOutbox';

import type { SignOutSyncDeps, Unsynced } from '../logic/signOutSync';

/** What of this account is not on the server yet, read again whenever something was sent or queued. Null while it is read,
 *  and when the phone's storage could not be read: then nothing is claimed. */
export function useUnsynced(sync: SignOutSyncDeps, uid: string): Unsynced | null {
  const [state, setState] = useState<Unsynced | null>(null);
  useEffect(() => {
    let on = true;
    const look = () =>
      void sync.summarise(uid).then(
        (u) => on && setState(u),
        () => on && setState(null)
      );
    look();
    const stop = subscribeAppOutbox(look);
    return () => {
      on = false;
      stop();
    };
  }, [sync, uid]);
  return state;
}
