import { api } from '@/lib/api';
import { wipeAccount } from '@/sync/wipeAccount';

import type { AuthBackend } from '../logic/backend';
import { deleteAccount, type DeleteOutcome, type Proof } from '../logic/deleteAccount';

/** Deletes the signed-in account everywhere (`DELETE /user/me`), then cleans this phone and signs out. */
export const removeAccount = (
  backend: AuthBackend,
  uid: string,
  proof: Proof,
  /** The account is gone from the server: from now on nothing it still answers is kept (the auth store). */
  onGone: () => void
): Promise<DeleteOutcome> =>
  deleteAccount(
    {
      reauthenticate: async (p) => {
        if (p !== 'google') {
          await backend.reauthenticate(p.password);
          return true;
        }
        if (!backend.google) throw new Error('No Google sign-in here');
        return backend.google.reauthenticate();
      },
      freshToken: () => backend.session(true),
      alone: (work) =>
        api.alone((request) => work(() => request('/user/me', { method: 'DELETE', asUid: uid }))),
      wipePhone: (gone) => {
        onGone();
        return wipeAccount(gone);
      },
      signOut: () => backend.signOut(),
    },
    uid,
    proof
  );
