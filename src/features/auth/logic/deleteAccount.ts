import { ApiError, isMoment, type ClosedAccount } from '@/lib/api/errors';

// Deleting the account (REL-01, web `useAccountDeletion`): the password or Google again, the server's deletion, then
// nothing of the account stays on this phone. Never queued: it happens now, online, or not at all.

/** Why it did not happen, as an i18n key; null when the account is gone. */
export type DeleteOutcome =
  | null
  | 'settings.reauthWrongPassword'
  | 'settings.reauthTooManyRequests'
  | 'settings.reauthFailed'
  | 'settings.reauthPopupClosed'
  | 'app.deleteAccount.otherGoogle'
  | 'app.auth.googleNoPlay'
  | 'settings.toast.reauthRequired'
  | 'settings.toast.deleteAccountFailed'
  | 'settings.toast.deleteBlockedStaff'
  | 'authSignIn.errNetwork';

/** What the person gives to show it is still them. */
export type Proof = { password: string } | 'google';

export interface DeleteAccountDeps {
  /** False when the person closed Google's sheet. */
  reauthenticate: (proof: Proof) => Promise<boolean>;
  /** A new token from Firebase: refused with `auth/user-not-found` once the login is gone. */
  freshToken: () => Promise<unknown>;
  /** Runs `work` while no other signed-in call goes out (`src/lib/api/client.ts`). */
  alone: (work: (remove: () => Promise<unknown>) => Promise<void>) => Promise<void>;
  wipePhone: (uid: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const codeOf = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

function reauthProblem(e: unknown, proof: Proof): DeleteOutcome {
  switch (codeOf(e)) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return proof === 'google' ? 'settings.reauthFailed' : 'settings.reauthWrongPassword';
    case 'auth/user-mismatch':
      return 'app.deleteAccount.otherGoogle';
    case 'google/no-play-services':
      return 'app.auth.googleNoPlay';
    case 'auth/too-many-requests':
      return 'settings.reauthTooManyRequests';
    case 'auth/network-request-failed':
      return 'authSignIn.errNetwork';
    default:
      return 'settings.reauthFailed';
  }
}

function serverProblem(e: unknown): DeleteOutcome {
  if (e instanceof ApiError) {
    if (e.serverError === 'staff_account') return 'settings.toast.deleteBlockedStaff';
    if (e.serverError === 'reauth_required') return 'settings.toast.reauthRequired';
    if (e.kind === 'network') return 'authSignIn.errNetwork';
  }
  return 'settings.toast.deleteAccountFailed';
}

/** No answer, or a failure halfway: the server may have finished all the same. */
const unsure = (e: unknown): boolean =>
  e instanceof ApiError && (e.kind !== 'http' || (e.status ?? 0) >= 500);

export async function deleteAccount(
  deps: DeleteAccountDeps,
  uid: string,
  proof: Proof
): Promise<DeleteOutcome> {
  try {
    if (!(await deps.reauthenticate(proof))) return 'settings.reauthPopupClosed';
  } catch (e) {
    return reauthProblem(e, proof);
  }

  /** The login goes last on the server, so without it everything else is gone too. */
  const loginGone = () =>
    deps.freshToken().then(
      () => false,
      (e: unknown) => codeOf(e) === 'auth/user-not-found'
    );

  let outcome: DeleteOutcome = null;
  try {
    await deps.alone(async (remove) => {
      try {
        await remove();
      } catch (e) {
        if (!(unsure(e) && (await loginGone()))) {
          outcome = serverProblem(e);
          return;
        }
      }
      // The account is gone. A problem on the phone must not read as "not deleted".
      for (const step of [() => deps.wipePhone(uid), deps.signOut]) {
        await step().catch((e: unknown) =>
          console.error('After account deletion', e instanceof Error ? e.name : 'unknown')
        );
      }
    });
  } catch (e) {
    outcome = serverProblem(e);
  }
  return outcome;
}

/** The day the account is deleted, or why it is still open. */
export type CloseOutcome = { closed: ClosedAccount } | { problem: NonNullable<DeleteOutcome> };

export interface CloseAccountDeps {
  reauthenticate: DeleteAccountDeps['reauthenticate'];
  /** Runs `work` while no other signed-in call goes out. */
  alone: (work: (server: CloseServer) => Promise<void>) => Promise<void>;
  /** Remembers on this phone that the account is closed. */
  remember: (uid: string, closed: ClosedAccount) => void;
  signOut: () => Promise<void>;
}

interface CloseServer {
  /** `POST /user/me/close`. */
  close: () => Promise<unknown>;
  /** The sign-in check, refused with `account_closed` and the day once it is closed. */
  check: () => Promise<unknown>;
}

/**
 * Closes the account now; the server deletes it after 30 days unless the person brings it back. Then a sign-out, which
 * keeps the writes that could not be sent: they go out if the person comes back, or go with the account.
 */
export async function closeAccount(
  deps: CloseAccountDeps,
  uid: string,
  proof: Proof
): Promise<CloseOutcome> {
  try {
    if (!(await deps.reauthenticate(proof))) return { problem: 'settings.reauthPopupClosed' };
  } catch (e) {
    return { problem: reauthProblem(e, proof) ?? 'settings.reauthFailed' };
  }
  let outcome: CloseOutcome = { problem: 'settings.toast.deleteAccountFailed' };
  try {
    await deps.alone(async ({ close, check }) => {
      let closed: ClosedAccount | null = null;
      let failure: unknown = null;
      try {
        const deleteAfter = ((await close()) as { deleteAfter?: unknown } | null)?.deleteAfter;
        if (isMoment(deleteAfter)) closed = { deleteAfter, canReopen: true };
      } catch (e) {
        failure = e;
      }
      // The answer was lost, or another device closed it a moment ago: the server knows.
      const elsewhere = failure instanceof ApiError && failure.serverError === 'account_closed';
      if (!closed && (failure === null || elsewhere || unsure(failure))) {
        closed = await check().then(
          () => null,
          (e: unknown) => (e instanceof ApiError ? (e.closed ?? null) : null)
        );
      }
      if (!closed) {
        outcome = {
          problem: serverProblem(failure) ?? 'settings.toast.deleteAccountFailed',
        };
        return;
      }
      outcome = { closed };
      deps.remember(uid, closed);
      await deps
        .signOut()
        .catch((e: unknown) =>
          console.error('After closing the account', e instanceof Error ? e.name : 'unknown')
        );
    });
  } catch (e) {
    outcome = { problem: serverProblem(e) ?? 'settings.toast.deleteAccountFailed' };
  }
  return outcome;
}
