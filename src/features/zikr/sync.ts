import * as Crypto from 'expo-crypto';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { authStore } from '@/features/auth/store';
import { api } from '@/lib/api';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';

import { fetchToday } from './api/summary';
import { openZikrDatabase } from './data/sqlite';
import { createZikrSyncRepo, type SyncClock, type ZikrSyncRepo } from './data/sync';
import { zikrToday } from './logic/day';
import { zikrStore } from './store';
import { createZikrSyncer } from './syncer';

// Connects zikr to the server.
//
// TODO(core): development builds only. CLAUDE.md rule 5 wants every "today" sent to the server to come from
// core's `getTrackingDay()`, which is not in the app yet (P1, P2-08). `zikrToday()` equals it only for
// someone with no saved place, so a release build must not send counts with it.
const SYNC_ENABLED = __DEV__;

/** Web `FLUSH_DELAY`. */
const TAP_DELAY_MS = 800;
const RETRY_MS = 30_000;

export interface ZikrSyncState {
  /** Batches on their way. */
  queued: number;
  /** Batches the server refused (kept on the phone). */
  refused: number;
  /** Guest counts the person may add to this account; 0 = nothing to ask. */
  guestOffer: number;
}

const IDLE: ZikrSyncState = { queued: 0, refused: 0, guestOffer: 0 };
let state = IDLE;
const listeners = new Set<() => void>();
let repo: ZikrSyncRepo | null = null;
let sync: () => Promise<void> = () => Promise.resolve();

const clock = (): SyncClock => {
  const now = new Date();
  return {
    now: now.getTime(),
    today: zikrToday(now),
    timezoneOffset: -now.getTimezoneOffset(),
  };
};

const account = (): string | null => {
  const a = authStore().get();
  return a.status === 'signed_in' && a.verified ? (a.user?.uid ?? null) : null;
};

function refresh(): void {
  const uid = account();
  let next = IDLE;
  if (repo && uid) {
    const offer = repo.guestOffer(clock().today);
    const kept = prefStore.getString(PREF_KEYS.zikrGuestKept) === `${uid}:${offer.signature}`;
    next = {
      queued: repo.queued(uid),
      refused: repo.refused(uid),
      guestOffer: kept ? 0 : offer.total,
    };
  }
  state = next;
  listeners.forEach((l) => l());
}

/** The person's answer about counts made before signing in. */
export function answerGuestOffer(add: boolean): void {
  const uid = account();
  if (!repo || !uid) return;
  const c = clock();
  if (add) {
    repo.adoptGuest(uid, c);
    zikrStore().reload();
    void sync();
  } else {
    prefStore.setString(PREF_KEYS.zikrGuestKept, `${uid}:${repo.guestOffer(c.today).signature}`);
  }
  refresh();
}

/** Mount once at the root. */
export function useZikrSync(): void {
  useEffect(() => {
    if (!SYNC_ENABLED) return;
    let alive = true;
    let tapTimer: ReturnType<typeof setTimeout> | undefined;
    const stops: (() => void)[] = [];

    void (async () => {
      const store = zikrStore();
      await store.start();
      const db = await openZikrDatabase();
      if (!alive) return;
      const newId = () => Crypto.randomUUID();
      const outbox = createOutbox({
        repo: createOutboxRepo(db),
        request: (path, opts) => api.request(path, opts),
        owner: account,
        newId,
        now: () => Date.now(),
      });
      outbox.recover();
      repo = createZikrSyncRepo(db, newId);
      sync = createZikrSyncer({
        repo: () => repo!,
        account,
        clock,
        flush: () => outbox.flush(),
        fetchToday,
        onChanged: () => {
          store.reload();
          refresh();
        },
      }).sync;

      const onAuth = () => {
        const a = authStore().get();
        // Until Firebase has answered, counts stay with the last account (store.ts).
        if (a.status === 'loading') return;
        store.setOwner(a.status === 'signed_in' ? (a.user?.uid ?? null) : null);
        refresh();
        void sync();
      };
      onAuth();
      stops.push(authStore().subscribe(onAuth));
      stops.push(
        store.onCounted(() => {
          clearTimeout(tapTimer);
          tapTimer = setTimeout(() => void sync(), TAP_DELAY_MS);
        })
      );
      const app = AppState.addEventListener('change', () => void sync());
      const retry = setInterval(() => {
        if (state.queued > 0 && AppState.currentState === 'active') void sync();
      }, RETRY_MS);
      stops.push(() => app.remove());
      stops.push(() => clearInterval(retry));
    })().catch((e: unknown) =>
      console.error('Zikr sync could not start', e instanceof Error ? e.name : 'unknown')
    );

    return () => {
      alive = false;
      clearTimeout(tapTimer);
      stops.forEach((s) => s());
    };
  }, []);
}

export function useZikrSyncState(): ZikrSyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}
