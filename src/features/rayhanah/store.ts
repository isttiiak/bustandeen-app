import type { QueryClient } from '@tanstack/react-query';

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
  CYCLE_DOMAIN,
  cycleOpOf,
  endOp,
  endWaits,
  pastWaits,
  fastEpisodesAsShown,
  pastOp,
  recordAsShown,
  SCHOOL_PATH,
  schoolOp,
  startOp,
  startWaits,
  type CycleOp,
  type EndBody,
  type PastBody,
  type StartBody,
} from './logic/writes';
import type { HerDays } from './api/excused';
import type { School } from './types';

// Rayhanah writes (P8-03), as the salat writes (P4-04): a change is saved in the encrypted outbox first and shown at once,
// laid over the server's copy, so it is still there after the app is killed. They are sent in the order she made them. A
// change the server refuses is emptied on the phone at once (doc 05), and she is told.

export interface CycleWritesState {
  /** Whose changes these are (the account whose cache is shown); null for a guest. */
  owner: string | null;
  /** Not yet on the server, oldest first. */
  ops: readonly CycleOp[];
  /** Changes that will not reach the server since she last saw the message, also from an earlier run of the app. */
  dropped: number;
}

export interface CycleWritesDeps {
  outbox: () => Promise<Outbox>;
  /** The account writes are queued for (signed in; sent once the server has confirmed it), else null. */
  account: () => string | null;
  /** The account whose server copy the cache holds. */
  cacheOwner: () => string | null;
  subscribeOwner: (listener: () => void) => () => void;
  subscribeOutbox: (listener: OutboxListener) => () => void;
  queryClient: () => QueryClient;
}

/** What a change of her days changes elsewhere: the prayers owed, the fasts, and the streaks that step over her days (web
 *  `refreshAfterCycleChange`). */
const CHANGED = [CYCLE_DOMAIN, 'salat', 'fasting', 'quran', 'hifz'];

export function refreshAfterCycleChange(qc: QueryClient, uid: string): void {
  for (const d of CHANGED) void qc.invalidateQueries({ queryKey: ownedKey(uid, d) });
}

const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

export function createCycleWrites(deps: CycleWritesDeps) {
  let outbox: Outbox | null = null;
  let starting: Promise<Outbox> | null = null;
  let state: CycleWritesState = { owner: null, ops: [], dropped: 0 };
  const listeners = new Set<() => void>();
  const stops: (() => void)[] = [];

  const publish = (next: CycleWritesState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  const unsent = (o: Outbox, uid: string): CycleOp[] =>
    o
      .unsentOps(uid, CYCLE_DOMAIN)
      .map(cycleOpOf)
      .filter((x): x is CycleOp => x !== null);

  function reload(): void {
    const owner = deps.cacheOwner();
    if (!outbox || !owner) return publish({ owner, ops: [], dropped: 0 });
    publish({
      owner,
      ops: unsent(outbox, owner),
      dropped: outbox.refusedOps(owner, CYCLE_DOMAIN).length,
    });
  }

  /** Keeps what she sees until the fresh copy comes. Each copy keeps the time it was read: the newest one is saved. */
  const keep = (uid: string, op: CycleOp) => {
    const qc = deps.queryClient();
    for (const q of qc
      .getQueryCache()
      .findAll({ queryKey: ownedKey(uid, CYCLE_DOMAIN, 'excuse') })) {
      const old = q.state.data as HerDays | undefined;
      if (!old?.record) continue;
      qc.setQueryData<HerDays>(
        q.queryKey,
        {
          ...old,
          record: settled(recordAsShown(old.record, [op], old.day)),
          fastEpisodes: old.fastEpisodes && fastEpisodesAsShown(old.fastEpisodes, [op]),
        },
        { updatedAt: q.state.dataUpdatedAt }
      );
    }
  };

  const onOutbox: OutboxListener = (event) => {
    if (event.op.domain !== CYCLE_DOMAIN) return;
    const op = cycleOpOf(event.op);
    const uid = event.op.ownerUid;
    // A refused one is already emptied by the outbox (`dropsWithRefused`), also when nothing listens here.
    if (event.type === 'sent' && op) keep(uid, op);
    reload();
    refreshAfterCycleChange(deps.queryClient(), uid);
  };

  function start(): Promise<Outbox> {
    starting ??= deps.outbox().then((o) => {
      outbox = o;
      stops.push(deps.subscribeOutbox(onOutbox), deps.subscribeOwner(reload));
      reload();
      return o;
    });
    starting.catch(() => {
      starting = null;
    });
    return starting;
  }

  /** Resolves to false when nothing was queued: a guest, or the same thing already waits (a second tap). */
  async function queue(
    build: (uid: string) => NewOp & { key: string },
    waitsAlready: (ops: readonly CycleOp[]) => boolean = () => false
  ): Promise<boolean> {
    const uid = deps.account();
    if (!uid) return false;
    const o = await start();
    if (waitsAlready(unsent(o, uid))) return false;
    const op = build(uid);
    // Only the school is one thing set again and again; the others keep their order.
    if (op.path === SCHOOL_PATH) o.replaceKeyed(op);
    else o.enqueue(op);
    reload();
    void o.flush();
    return true;
  }

  return {
    start,
    startPeriod: (body: StartBody) => queue((uid) => startOp(uid, body), startWaits),
    endPeriod: (body: EndBody) => queue((uid) => endOp(uid, body), endWaits),
    addPast: (body: PastBody) =>
      queue(
        (uid) => pastOp(uid, body),
        (ops) => pastWaits(ops, body)
      ),
    setSchool: (school: School) => queue((uid) => schoolOp(uid, school)),

    /** Sends what waits before a change that needs a connection, which must land after it. False: something still waits. */
    async sendFirst(): Promise<boolean> {
      const uid = deps.account();
      if (!uid) return false;
      const o = await start();
      if (unsent(o, uid).length === 0) return true;
      o.retryNow(uid);
      await o.flush();
      return unsent(o, uid).length === 0;
    },

    get: (): CycleWritesState => state,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      void start().catch((e: unknown) =>
        console.error('Queued writes could not start', errorName(e))
      );
      return () => listeners.delete(listener);
    },

    /** She has seen the "could not be saved" message. */
    dismissDropped(): void {
      if (state.dropped === 0) return;
      if (state.owner) outbox?.forgetAllRefused(state.owner, CYCLE_DOMAIN);
      publish({ ...state, dropped: 0 });
    },

    /** For tests. */
    stop(): void {
      stops.splice(0).forEach((s) => s());
    },
  };
}

/** On the server now, so nothing of it waits. A new period has no id until it is read again. */
const settled = (record: ReturnType<typeof recordAsShown>): ReturnType<typeof recordAsShown> => ({
  ...record,
  active: record.active && { ...record.active, waiting: false },
  logs: record.logs.map((l) => (l.waiting ? { ...l, waiting: false } : l)),
});

export type CycleWrites = ReturnType<typeof createCycleWrites>;

let shared: CycleWrites | null = null;

/** The app's Rayhanah writes, over the app's one outbox. */
export function cycleWrites(): CycleWrites {
  shared ??= createCycleWrites({
    outbox: appOutbox,
    account: queueAccount,
    cacheOwner: getCacheOwner,
    subscribeOwner: subscribeCacheOwner,
    subscribeOutbox: subscribeAppOutbox,
    queryClient: appQueryClient,
  });
  return shared;
}

/** For tests: forget the shared store. */
export function resetCycleWritesForTests(): void {
  shared?.stop();
  shared = null;
}
