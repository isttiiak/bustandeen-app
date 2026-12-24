import { api } from '@/lib/api';
import { wipeAccount } from '@/sync/wipeAccount';

import type { AuthBackend } from '../logic/backend';
import { deleteAccount, type DeleteOutcome, type Proof } from '../logic/deleteAccount';

/** Deletes the signed-in account everywhere (`DELETE /user/me`), then cleans this phone and signs out. */
export const removeAccount = (
  backend: AuthBackend,
  uid: string,
  proof: Proof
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
      wipePhone: wipeAccount,
      signOut: () => backend.signOut(),
    },
    uid,
    proof
  );
