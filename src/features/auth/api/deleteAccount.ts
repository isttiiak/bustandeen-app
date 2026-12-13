import { api } from '@/lib/api';
import { wipeAccount } from '@/sync/wipeAccount';

import type { AuthBackend } from '../logic/backend';
import { deleteAccount, type DeleteOutcome } from '../logic/deleteAccount';

/** Deletes the signed-in account everywhere (`DELETE /user/me`), then cleans this phone and signs out. */
export const removeAccount = (
  backend: AuthBackend,
  uid: string,
  password: string
): Promise<DeleteOutcome> =>
  deleteAccount(
    {
      reauthenticate: (p) => backend.reauthenticate(p),
      freshToken: () => backend.session(true),
      alone: (work) =>
        api.alone((request) => work(() => request('/user/me', { method: 'DELETE', asUid: uid }))),
      wipePhone: wipeAccount,
      signOut: () => backend.signOut(),
    },
    uid,
    password
  );
