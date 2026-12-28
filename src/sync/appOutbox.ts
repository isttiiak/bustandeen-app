import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { openSqlRunner } from '@/db/runner';
import { authStore } from '@/features/auth/store';
import { NOTES_PATH } from '@/features/quran/logic/writes';
import { dropsWithRefused } from '@/features/rayhanah/logic/writes';
import { BATCH_PATH } from '@/features/zikr/data/sync';
import { api } from '@/lib/api';

import { maxOpAge } from './closedAccounts';
import { createOutbox, type Outbox } from './outbox/engine';
import { createOutboxRepo, type OutboxOp } from './outbox/repo';

// The app's one outbox (doc 04 section 5): every queued write of every feature goes through this engine, so two
// engines never walk the same table.

/** The account writes are queued for and sent as: signed in and verified by the server, else none (a guest's
 *  choices stay on the phone, as on the website). */
export function syncAccount(): string | null {
  const a = authStore().get();
  return a.status === 'signed_in' && a.verified ? (a.user?.uid ?? null) : null;
}

/** The account a tap is queued for: signed in, whether or not the server has confirmed it since the app started.
 *  Without a connection it cannot confirm, and the tap must still be kept. The write waits: only a confirmed account
 *  sends (`syncAccount`, the engine's owner), and only its own writes. */
export function queueAccount(): string | null {
  const a = authStore().get();
  return a.status === 'signed_in' ? (a.user?.uid ?? null) : null;
}

/** What happened to a queued write: on the server, or not going through (refused, too old). */
export type OutboxEvent =
  { type: 'sent'; op: OutboxOp } | { type: 'given_up'; op: OutboxOp; state: 'failed' | 'dead' };

export type OutboxListener = (event: OutboxEvent) => void;

const listeners = new Set<OutboxListener>();

/** Features follow their own writes here (each checks `op.domain`). Returns the unsubscribe. */
export function subscribeAppOutbox(listener: OutboxListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** One listener that throws must not keep the others from hearing (the engine already guards the call). */
function emit(event: OutboxEvent): void {
  listeners.forEach((l) => {
    try {
      l(event);
    } catch (e) {
      console.error('Outbox listener failed', e instanceof Error ? e.name : 'unknown');
    }
  });
}

type BeforeSending = (outbox: Outbox, owner: string) => void;
const beforeListeners = new Set<BeforeSending>();

/** Runs before each round of sending, for a feature whose waiting write must carry the current day. */
export function beforeSending(listener: BeforeSending): void {
  beforeListeners.add(listener);
}

let held = false;

/** Maintenance, or a build that is too old to write (P2-15): writes stay queued. Off again sends what waits. */
export function holdAppOutbox(on: boolean): void {
  if (held === on) return;
  held = on;
  if (!on) void flushAppOutbox();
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
      beforeRun: (owner) => beforeListeners.forEach((l) => l(outbox, owner)),
      held: () => held,
      maxAgeMs: maxOpAge,
      emptied: dropsWithRefused,
      onSent: (op) => emit({ type: 'sent', op }),
      onGivenUp: (op, state) => emit({ type: 'given_up', op, state }),
      // Every flush (a feature's write, the start, the return to the app) sets the retry timer.
      onFlushed: () => scheduleRetry(outbox),
    });
    outbox.recover();
    // Two stay, because a screen still tells the person of them: a refused Quran note, which is their own words, and
    // refused zikr counts (without them the zikr card would say that everything is saved).
    outbox.forgetOldRefused([NOTES_PATH, BATCH_PATH]);
    return outbox;
  });
  // A failed open is tried again next time instead of being remembered.
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let foreground = AppState.currentState === 'active';

function clearRetryTimer(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

/**
 * While the app is open, wakes the outbox when its next backed-off write is due (30 s, 60 s, 2 min ... 15 min),
 * so a mark made offline goes out soon after the network is back, without a network listener (P4-16).
 */
function scheduleRetry(outbox: Outbox): void {
  clearRetryTimer();
  if (!foreground) return;
  const at = outbox.nextRetryAt();
  if (at === null) return;
  retryTimer = setTimeout(
    () => {
      retryTimer = null;
      void flushAppOutbox();
    },
    Math.max(0, at - Date.now())
  );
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
      foreground = state === 'active';
      // No timers in the background: the next return to the app sends what waits.
      if (foreground) void flushAppOutbox();
      else clearRetryTimer();
    });
    return () => {
      stopAuth();
      app.remove();
      clearRetryTimer();
    };
  }, []);
}

/** For tests: forget the engine. */
export function resetAppOutboxForTests(): void {
  ready = null;
  held = false;
  clearRetryTimer();
  foreground = true;
}
