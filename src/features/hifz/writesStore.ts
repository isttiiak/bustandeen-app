import { getUserTimezoneOffset } from '@bustandeen/core';

import type { AyahSpot } from '@/content/quran/text';
import type { Clock, KeyedOp } from '@/features/quran/logic/writes';
import type { QuranWritesDeps } from '@/features/quran/writesStore';
import { counterDay } from '@/lib/days';
import {
  getCacheOwner,
  ownedKey,
  queryClient as appQueryClient,
  subscribeCacheOwner,
} from '@/lib/query';
import { appOutbox, queueAccount, subscribeAppOutbox, type OutboxListener } from '@/sync/appOutbox';
import type { Outbox } from '@/sync/outbox/engine';
import type { NewOp } from '@/sync/outbox/repo';

import {
  addOp,
  HIFZ_DOMAIN,
  hifzAfter,
  hifzOpOf,
  removeOp,
  reviewOp,
  sameAyah,
  targetsOp,
  type HifzOp,
} from './logic/writes';
import type { HifzDay, HifzResult, HifzTargets } from './types';

// Hifz writes (P6-10), as the Quran's (`features/quran/writesStore.ts`): saved in the outbox first and shown at once, by
// laying the unsent writes over the server's copy.

export interface HifzWritesState {
  owner: string | null;
  /** Unsent writes, oldest first. */
  ops: readonly HifzOp[];
  /** Reviews that could not be sent yet: the server has not set their next day. */
  waitingReviews: number;
  /** Writes that will not go through, since the person last saw the message. */
  dropped: number;
}

export type HifzWritesDeps = Omit<QuranWritesDeps, 'resetKhatam' | 'clearSessionDetails'>;

const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

export function createHifzWrites(deps: HifzWritesDeps) {
  let outbox: Outbox | null = null;
  let starting: Promise<Outbox> | null = null;
  let state: HifzWritesState = { owner: null, ops: [], waitingReviews: 0, dropped: 0 };
  /** Writes still here after a try to send them. One on its way is not called waiting. */
  let tried = new Set<string>();
  const listeners = new Set<() => void>();
  const stops: (() => void)[] = [];

  const publish = (next: HifzWritesState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  /** `after`: a try to send has just ended. */
  function reload(after = false): void {
    const owner = deps.cacheOwner();
    const rows = outbox && owner ? outbox.unsentOps(owner, HIFZ_DOMAIN) : [];
    tried = new Set(rows.map((r) => r.id).filter((id) => after || tried.has(id)));
    const known = rows.flatMap((row) => {
      const op = hifzOpOf(row);
      return op ? [{ op, waits: op.kind === 'review' && tried.has(row.id) }] : [];
    });
    publish({
      owner,
      ops: known.map((k) => k.op),
      waitingReviews: known.filter((k) => k.waits).length,
      dropped: owner === state.owner ? state.dropped : 0,
    });
  }

  const days = (uid: string) => ownedKey(uid, HIFZ_DOMAIN, 'day');

  /** Changes the saved copies as the server just did, so nothing jumps back until they are read again. */
  function changeCopies(uid: string, op: HifzOp) {
    const qc = deps.queryClient();
    for (const { queryKey, state: q } of qc.getQueryCache().findAll({ queryKey: days(uid) })) {
      qc.setQueryData<HifzDay>(
        queryKey,
        (old) => old && hifzAfter(old, String(queryKey[3]), op),
        // As old as it was: the streak and the next day are the server's.
        { updatedAt: q.dataUpdatedAt }
      );
    }
  }

  const onOutbox: OutboxListener = (event) => {
    if (event.op.domain !== HIFZ_DOMAIN) return;
    const uid = event.op.ownerUid;
    const op = hifzOpOf(event.op);
    if (event.type === 'sent' && op) changeCopies(uid, op);
    reload();
    if (event.type === 'given_up' && uid === state.owner) {
      publish({ ...state, dropped: state.dropped + 1 });
    }
    // Once, after the last of a queue, not after each.
    if (!outbox?.unsent(uid, HIFZ_DOMAIN)) {
      void deps.queryClient().invalidateQueries({ queryKey: days(uid) });
    }
  };

  function start(): Promise<Outbox> {
    starting ??= deps.outbox().then((o) => {
      outbox = o;
      stops.push(
        deps.subscribeOutbox(onOutbox),
        deps.subscribeOwner(() => reload(true))
      );
      // What is here already was left by an earlier run of the app.
      reload(true);
      return o;
    });
    starting.catch(() => {
      starting = null;
    });
    return starting;
  }

  /** Resolves to the op id, or null when nothing was queued (a guest, or `unless`). */
  async function queue(
    build: (uid: string, clock: Clock) => { adds: NewOp } | { sets: KeyedOp },
    unless: () => boolean = () => false
  ): Promise<string | null> {
    const uid = deps.account();
    if (!uid) return null;
    // Built before the outbox opens: the day is the one at the tap.
    const op = build(uid, deps.clock());
    const o = await start();
    if (unless()) return null;
    const id = 'sets' in op ? o.replaceKeyed(op.sets) : o.enqueue(op.adds);
    reload();
    void o.flush().then(() => reload(true));
    return id;
  }

  return {
    start,

    /** Into the list: the next one of the muṣḥaf, or one the person picked. */
    add: (spot: AyahSpot, how: 'next' | 'manual') =>
      queue((uid, clock) => ({ adds: addOp(uid, spot, how, clock) })),

    remove: (spot: AyahSpot) => queue((uid, clock) => ({ adds: removeOp(uid, spot, clock) })),

    /** How it went. A second answer while the first still waits is a double tap: it would move the next day twice. */
    review: (spot: AyahSpot, result: HifzResult) =>
      queue(
        (uid, clock) => ({ adds: reviewOp(uid, spot, result, clock) }),
        () => {
          const last = state.ops.findLast((op) => op.kind !== 'targets' && sameAyah(op.body, spot));
          return last?.kind === 'review';
        }
      ),

    setTargets: (targets: HifzTargets) =>
      queue((uid, clock) => ({ sets: targetsOp(uid, targets, clock) })),

    get: (): HifzWritesState => state,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      void start().catch((e: unknown) =>
        console.error('Hifz writes could not start', errorName(e))
      );
      return () => listeners.delete(listener);
    },

    /** The person has been told. */
    clearDropped(): void {
      if (state.dropped > 0) publish({ ...state, dropped: 0 });
    },

    /** For tests. */
    stop(): void {
      stops.splice(0).forEach((s) => s());
    },
  };
}

export type HifzWrites = ReturnType<typeof createHifzWrites>;

let shared: HifzWrites | null = null;

/** The app's hifz writes, over the app's one outbox. */
export function hifzWrites(): HifzWrites {
  shared ??= createHifzWrites({
    outbox: appOutbox,
    account: queueAccount,
    cacheOwner: getCacheOwner,
    subscribeOwner: subscribeCacheOwner,
    subscribeOutbox: subscribeAppOutbox,
    queryClient: appQueryClient,
    clock: () => ({ today: counterDay(new Date()), timezoneOffset: getUserTimezoneOffset() }),
  });
  return shared;
}
