import { getUserTimezoneOffset } from '@bustandeen/core';
import * as Crypto from 'expo-crypto';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { authStore } from '@/features/auth/store';
import { subscribeDayStart } from '@/features/settings/dayStart';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { appOutbox, queueAccount, subscribeAppOutbox, syncAccount } from '@/sync/appOutbox';

import { createZikrAccount, isAccountZikrDomain } from './account';
import { fetchGoal, fetchStreak, fetchTypes } from './api/account';
import { fetchToday } from './api/summary';
import { openZikrDatabase } from './data/sqlite';
import { createZikrSyncRepo, type SyncClock, type ZikrSyncRepo } from './data/sync';
import { zikrToday } from './logic/day';
import { zikrStore } from './store';
import { createZikrSyncer } from './syncer';

// Connects zikr to the server, in every build since P5-01 (D27's condition, core's counter day, is met:
// `zikrToday()` is core's `getTrackingDay`, P2-08/D29; owner, 2026-12-11).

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

/**
 * The moment, its counter day and the offset sent with it. The offset is core's (the saved place's clock, else
 * the phone's), as the website sends and as salat does, so a phone in another zone than its place sends the
 * offset its day was counted in.
 */
export const syncClock = (now: Date = new Date()): SyncClock => ({
  now: now.getTime(),
  today: zikrToday(now),
  timezoneOffset: getUserTimezoneOffset(),
});
const clock = (): SyncClock => syncClock();

const account = syncAccount;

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

/** Counts of the account not in a batch yet, and whether the server refused any (for the sign-out dialog). */
export async function zikrOnPhone(uid: string): Promise<{ unstaged: number; refused: boolean }> {
  const r = repo ?? createZikrSyncRepo(await openZikrDatabase(), () => Crypto.randomUUID());
  return { unstaged: r.unstaged(uid), refused: r.refused(uid) > 0 };
}

/** Batches and sends the counts now. */
export const syncZikrNow = (): Promise<void> => sync();

/** Mount once at the root. */
export function useZikrSync(): void {
  useEffect(() => {
    let alive = true;
    let tapTimer: ReturnType<typeof setTimeout> | undefined;
    const stops: (() => void)[] = [];

    void (async () => {
      const store = zikrStore();
      await store.start();
      const db = await openZikrDatabase();
      if (!alive) return;
      // The app's one engine (src/sync/appOutbox.ts): it also sends other features' writes.
      const outbox = await appOutbox();
      if (!alive) return;
      repo = createZikrSyncRepo(db, () => Crypto.randomUUID());
      // The account's list, goal and streak (P5-02).
      const zikrAccount = createZikrAccount({
        store,
        outbox: () => Promise.resolve(outbox),
        account,
        queueAccount,
        clock,
        prefs: prefStore,
        fetchTypes,
        fetchGoal,
        fetchStreak,
      });
      stops.push(store.onAccountEdit((edit) => void zikrAccount.send(edit)));
      stops.push(
        subscribeAppOutbox((e) => {
          if (isAccountZikrDomain(e.op.domain)) void zikrAccount.refresh();
        })
      );
      const counts = createZikrSyncer({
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
      // After counts reach the server, its streak may have moved.
      sync = () => counts().then(() => zikrAccount.refreshStreak());

      const onAuth = () => {
        const a = authStore().get();
        // Until Firebase has answered, counts stay with the last account (store.ts).
        if (a.status === 'loading') return;
        store.setOwner(a.status === 'signed_in' ? (a.user?.uid ?? null) : null);
        refresh();
        void sync();
        void zikrAccount.refresh();
      };
      onAuth();
      stops.push(authStore().subscribe(onAuth));
      stops.push(
        store.onCounted(() => {
          clearTimeout(tapTimer);
          tapTimer = setTimeout(() => void sync(), TAP_DELAY_MS);
        })
      );
      // The day may be another one now: show its counts, and ask for the streak as of it. Counts already made keep the
      // day they were made on.
      stops.push(
        subscribeDayStart(() => {
          store.refreshDay();
          void sync();
        })
      );
      const app = AppState.addEventListener('change', (next) => {
        void sync();
        // Back in front: what changed on the website (list, goal) shows, as the web reads again on focus.
        if (next === 'active') void zikrAccount.refresh();
      });
      const retry = setInterval(() => {
        if (AppState.currentState !== 'active') return;
        // A screen left open follows the day (at Maghrib in the Hijri day), as the Quran numbers do.
        const newDay = store.refreshDay();
        if (newDay || state.queued > 0) void sync();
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
