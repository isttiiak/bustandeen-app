import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { ApiError, setSessionProvider } from '@/lib/api';

import type { AuthBackend, AuthUser } from './logic/backend';
import type { DeleteOutcome, Proof } from './logic/deleteAccount';

// Who is signed in. The app renders from Firebase's local session at once and talks to the server in the
// background, like the web (`App.tsx` `onUser`).

export interface AuthSnapshot {
  /** `loading` until Firebase has read its saved session. */
  status: 'loading' | 'guest' | 'unverified' | 'signed_in';
  user: AuthUser | null;
  /** The server accepted this sign-in. False while offline; tried again when the app returns. */
  verified: boolean;
  /** Why the server ended the sign-in, until the next one. */
  ended: 'disabled' | 'refused' | null;
}

export interface AuthDeps {
  backend: AuthBackend;
  /** `stillMe`: whether `uid` is still the account signed in, to ask before anything of the answer is kept. */
  verify: (uid: string, stillMe: () => boolean) => Promise<unknown>;
  /** `onGone`: call it once the server has deleted the account, before the phone is cleaned. */
  remove?: (
    backend: AuthBackend,
    uid: string,
    proof: Proof,
    onGone: () => void
  ) => Promise<DeleteOutcome>;
}

const GUEST: AuthSnapshot = { status: 'guest', user: null, verified: false, ended: null };

export function createAuthStore({ backend, verify, remove }: AuthDeps) {
  const listeners = new Set<() => void>();
  let snap: AuthSnapshot = { ...GUEST, status: 'loading' };
  /** Deleted, while the sign-out may still be on its way: a sign-in answer that waited must not write again. */
  let deleted: string | null = null;
  /** Failed tries in a row, and when the next one may run (`retryDue`). */
  let failed = 0;
  let nextTry = 0;
  let verifying: { uid: string; run: Promise<void> } | null = null;

  const emit = (next: AuthSnapshot) => {
    snap = next;
    listeners.forEach((l) => l());
  };

  /** One check at a time per account; a second caller waits for the one that is running. */
  function verifyNow(): Promise<void> {
    const { user } = snap;
    if (snap.status !== 'signed_in' || !user || snap.verified) return Promise.resolve();
    if (verifying?.uid === user.uid) return verifying.run;
    const mine = { uid: user.uid, run: Promise.resolve() };
    verifying = mine;
    mine.run = verifyUser(user.uid).finally(() => {
      if (verifying !== mine) return;
      verifying = null;
      if (snap.status !== 'signed_in' || snap.verified) return;
      nextTry = Date.now() + (FIRST_RETRIES_MS[failed] ?? RETRY_VERIFY_MS);
      failed += 1;
    });
    return mine.run;
  }

  async function verifyUser(uid: string): Promise<void> {
    const stillMe = () => snap.status === 'signed_in' && snap.user?.uid === uid && deleted !== uid;
    try {
      await verify(uid, stillMe);
      if (stillMe()) emit({ ...snap, verified: true });
    } catch (e) {
      // Only a real refusal ends the session: not a rate limit, a server error or no network.
      // Confirmed a moment ago, with a token from before: not a refusal (recheckEmail gets a new token).
      if (e instanceof ApiError && e.serverError === 'email_not_verified') {
        if (stillMe()) emit({ ...snap, status: 'unverified' });
        return;
      }
      const refused =
        e instanceof ApiError && e.kind === 'http' && (e.status === 401 || e.status === 403);
      if (refused && stillMe()) {
        const ended = e.serverError === 'account_disabled' ? 'disabled' : 'refused';
        emit({ ...GUEST, ended });
        await backend.signOut().catch(() => undefined);
      }
    }
  }

  function onUser(user: AuthUser | null): void {
    if (snap.user?.uid !== user?.uid) failed = 0;
    if (!user) {
      deleted = null;
      emit({ ...GUEST, ended: snap.ended });
      return;
    }
    const same = snap.user?.uid === user.uid;
    emit({
      status: user.emailVerified ? 'signed_in' : 'unverified',
      user,
      verified: same && snap.verified,
      ended: null,
    });
    // The server keeps no account for an unconfirmed email, so it is not asked (web).
    void verifyNow();
  }

  let rechecking: Promise<boolean> | null = null;

  /** Has the email been confirmed since? True once it has. Rejects with Firebase's error (no network). */
  async function lookAgain(): Promise<boolean> {
    const uid = snap.user?.uid;
    if (snap.status !== 'unverified' || !uid) return snap.status === 'signed_in';
    const user = await backend.refresh();
    // Signed out, or another account, while Firebase was answering.
    if (user?.uid !== uid || snap.user?.uid !== uid) return false;
    if (user.emailVerified) onUser(user);
    return user.emailVerified;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => snap,
    start: () => backend.onUser(onUser),
    retryVerify: verifyNow,
    /** The wait after the last failed try is over. */
    retryDue: () => Date.now() >= nextTry,
    recheckEmail(): Promise<boolean> {
      rechecking ??= lookAgain().finally(() => {
        rechecking = null;
      });
      return rechecking;
    },
    /** Rejects with Firebase's error; the screen turns it into a message. */
    signIn: (email: string, password: string) => backend.signIn(email.trim(), password),
    google: backend.google,
    signOut: () => backend.signOut(),
    /** Deletes the account for good (logic/deleteAccount.ts); on success the person is a guest. */
    async deleteAccount(proof: Proof): Promise<DeleteOutcome> {
      const uid = snap.user?.uid;
      if (!uid || !remove) return 'settings.toast.deleteAccountFailed';
      return remove(backend, uid, proof, () => {
        deleted = uid;
      });
    },
  };
}

export type AuthStore = ReturnType<typeof createAuthStore>;

let shared: AuthStore | null = null;

export function authStore(): AuthStore {
  if (!shared) {
    // Loaded on first use so unit tests never load the native Firebase module.
    /* eslint-disable @typescript-eslint/no-require-imports -- lazy native module, see above */
    const { firebaseBackend } =
      require('@/platform/firebaseAuth') as typeof import('@/platform/firebaseAuth');
    const { verifyAccount } = require('./api/verify') as typeof import('./api/verify');
    const { removeAccount } =
      require('./api/deleteAccount') as typeof import('./api/deleteAccount');
    /* eslint-enable @typescript-eslint/no-require-imports */
    setSessionProvider(firebaseBackend.session);
    shared = createAuthStore({
      backend: firebaseBackend,
      verify: verifyAccount,
      remove: removeAccount,
    });
  }
  return shared;
}

/** While the server has not confirmed the sign-in and the app is open. */
export const RETRY_VERIFY_MS = 30_000;
/** The first tries after a failed one come sooner: nothing is sent or read until the answer. */
export const FIRST_RETRIES_MS = [3_000, 6_000, 12_000];

/** Mount once at the root. */
export function useAuthStart(store: AuthStore = authStore()): void {
  useEffect(() => {
    const stop = store.start();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      void store.retryVerify();
      // Back from the confirmation link in the browser.
      void store.recheckEmail().catch(() => undefined);
    });
    // Back online without leaving the app: nothing else asks again, and sync waits for the answer.
    const timer = setInterval(() => {
      if (AppState.currentState === 'active' && store.retryDue()) void store.retryVerify();
    }, 1000);
    return () => {
      stop();
      sub.remove();
      clearInterval(timer);
    };
  }, [store]);
}

export function useAuth(store: AuthStore = authStore()): AuthSnapshot {
  return useSyncExternalStore(store.subscribe, store.get);
}
