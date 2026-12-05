import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { openSqlRunner } from '@/db/runner';
import { authStore } from '@/features/auth/store';
import { api } from '@/lib/api';

import { createOutbox, type Outbox } from './outbox/engine';
import { createOutboxRepo } from './outbox/repo';

// The app's one outbox (doc 04 section 5): every queued write of every feature goes through this engine, so two
// engines never walk the same table.

/** The account writes are queued for and sent as: signed in and verified by the server, else none (a guest's
 *  choices stay on the phone, as on the website). */
export function syncAccount(): string | null {
  const a = authStore().get();
  return a.status === 'signed_in' && a.verified ? (a.user?.uid ?? null) : null;
}

let ready: Promise<Outbox> | null = null;

/** Opens the database and the engine once; ops cut off by an app kill go back in the queue first. */
export function appOutbox(): Promise<Outbox> {
  ready ??= openSqlRunner().then((db) => {
    const outbox = createOutbox({
      repo: createOutboxRepo(db),
      request: (path, opts) => api.request(path, opts),
      owner: syncAccount,
      newId: () => Crypto.randomUUID(),
      now: () => Date.now(),
    });
    outbox.recover();
    return outbox;
  });
  // A failed open is tried again next time instead of being remembered.
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

/** Sends what waits, ignoring a database that would not open (the writes stay queued for the next try). */
export function flushAppOutbox(): Promise<void> {
  return appOutbox()
    .then((o) => o.flush())
    .catch((e: unknown) =>
      console.error('Outbox could not run', e instanceof Error ? e.name : 'unknown')
    );
}

/** Mounted once at the root: send what waits on start, after a sign-in, and on return to the app. */
export function useAppOutbox(): void {
  useEffect(() => {
    void flushAppOutbox();
    const stopAuth = authStore().subscribe(() => {
      if (syncAccount()) void flushAppOutbox();
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void flushAppOutbox();
    });
    return () => {
      stopAuth();
      app.remove();
    };
  }, []);
}

/** For tests: forget the engine. */
export function resetAppOutboxForTests(): void {
  ready = null;
}
