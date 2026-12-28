import { api } from '@/lib/api';
import { noteClosed } from '@/sync/closedAccounts';
import { wipeAccount } from '@/sync/wipeAccount';

import type { AuthBackend } from '../logic/backend';
import {
  closeAccount,
  deleteAccount,
  type CloseOutcome,
  type DeleteOutcome,
  type Proof,
} from '../logic/deleteAccount';

async function reauthenticate(backend: AuthBackend, proof: Proof): Promise<boolean> {
  if (proof !== 'google') {
    await backend.reauthenticate(proof.password);
    return true;
  }
  if (!backend.google) throw new Error('No Google sign-in here');
  return backend.google.reauthenticate();
}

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
      reauthenticate: (p) => reauthenticate(backend, p),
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

/** Closes the signed-in account (`POST /user/me/close`) and signs out; the server deletes it after 30 days. */
export const shutAccount = (
  backend: AuthBackend,
  uid: string,
  proof: Proof
): Promise<CloseOutcome> =>
  closeAccount(
    {
      reauthenticate: (p) => reauthenticate(backend, p),
      alone: (work) =>
        api.alone((request) =>
          work({
            close: () => request('/user/me/close', { method: 'POST', asUid: uid }),
            check: () => request('/auth/verify', { method: 'POST', body: {}, asUid: uid }),
          })
        ),
      remember: noteClosed,
      signOut: () => backend.signOut(),
    },
    uid,
    proof
  );

/** Brings back an account its owner closed (`POST /user/me/reopen`). Only ever on the person's own tap. */
export const reopenAccount = (uid: string): Promise<unknown> =>
  api.request('/user/me/reopen', { method: 'POST', asUid: uid });
