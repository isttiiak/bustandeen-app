import type { QueryClient } from '@tanstack/react-query';

import {
  getCacheOwner,
  ownedKey,
  queryClient as appQueryClient,
  subscribeCacheOwner,
} from '@/lib/query';
import { appOutbox, queueAccount, subscribeAppOutbox, type OutboxListener } from '@/sync/appOutbox';
import type { Outbox } from '@/sync/outbox/engine';

import {
  applySalatOps,
  applyTahajjudOps,
  keepFirstCompletedAt,
  keepFirstTahajjudAt,
  keepFirstPrayedAt,
  naflOp,
  partsToRefresh,
  prayerOp,
  SALAT_DOMAIN,
  salatOpOf,
  tahajjudOp,
  type SalatOp,
  type TahajjudBody,
  type TahajjudState,
  type UpdateNaflVars,
  type UpdatePrayerVars,
} from './logic/writes';
import type { SalatLog } from './types';

// Salat writes (P4-04). A tap is saved in the outbox first, in place of a waiting tap on the same prayer, and is
// shown at once: the screen's log is the server's copy with the account's unsent ops laid over it, read from the
// outbox table, so it is still there after the app is killed. Once an op is on the server its day is read again;
// if the server refuses it for good (or it waited 14 days) it is dropped from the screen and the person is told.

export interface SalatWritesState {
  /** Whose ops these are (the account whose cache is shown); null for a guest. */
  owner: string | null;
  /** Unsent ops, oldest first. While there are any, "will sync" may show. */
  ops: readonly SalatOp[];
  /** Changes that will not reach the server since the person last saw the message. */
  dropped: number;
}

export interface SalatWritesDeps {
  outbox: () => Promise<Outbox>;
  /** The account writes are queued for (signed in; sent once the server has confirmed it), else null. */
  account: () => string | null;
  /** The account whose server copy the cache holds. */
  cacheOwner: () => string | null;
  subscribeOwner: (listener: () => void) => () => void;
  subscribeOutbox: (listener: OutboxListener) => () => void;
  queryClient: () => QueryClient;
  now: () => Date;
}

const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

export function createSalatWrites(deps: SalatWritesDeps) {
  let outbox: Outbox | null = null;
  let starting: Promise<Outbox> | null = null;
  let state: SalatWritesState = { owner: null, ops: [], dropped: 0 };
  const listeners = new Set<() => void>();
  const stops: (() => void)[] = [];
  /** On the server, but its day was never read here: shown until its day is read. */
  let landed: { uid: string; op: SalatOp }[] = [];

  const publish = (next: SalatWritesState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  /** Reads the account's unsent ops from the table (synchronous once the outbox is open). */
  function reload(): void {
    const owner = deps.cacheOwner();
    const ops =
      outbox && owner
        ? outbox
            .unsentOps(owner, SALAT_DOMAIN)
            .map(salatOpOf)
            .filter((o): o is SalatOp => o !== null)
        : [];
    const settling = landed.filter((l) => l.uid === owner).map((l) => l.op);
    publish({
      ...state,
      owner,
      ops: [...settling, ...ops],
      dropped: owner === state.owner ? state.dropped : 0,
    });
  }

  const refresh = (uid: string, op: SalatOp) => {
    const qc = deps.queryClient();
    for (const part of partsToRefresh(op)) {
      void qc.invalidateQueries({ queryKey: ownedKey(uid, SALAT_DOMAIN, ...part) });
    }
  };

  const onOutbox: OutboxListener = (event) => {
    if (event.op.domain !== SALAT_DOMAIN) return;
    const op = salatOpOf(event.op);
    const uid = event.op.ownerUid;
    if (event.type === 'sent') {
      // Keep what the person sees until the fresh copy comes (the web's optimistic cache stays the same way).
      if (op?.kind === 'tahajjud') {
        deps
          .queryClient()
          .setQueryData<TahajjudState>(
            ownedKey(uid, SALAT_DOMAIN, 'tahajjud', op.body.night),
            (old) => applyTahajjudOps(old, op.body.night, [op])
          );
      } else if (op) {
        const queryKey = ownedKey(uid, SALAT_DOMAIN, 'log', op.body.date);
        const qc = deps.queryClient();
        if (qc.getQueryData(queryKey)) {
          qc.setQueryData<SalatLog>(queryKey, (old) => (old ? applySalatOps(old, [op]) : old));
        } else {
          // The day's first read is still on its way and may have left before this mark: its answer would show the mark
          // undone. Read again, and keep the mark on screen until then.
          const mine = { uid, op };
          landed.push(mine);
          void qc
            .cancelQueries({ queryKey })
            .then(() => qc.invalidateQueries({ queryKey }))
            .catch(() => undefined)
            .finally(() => {
              // That read can fail too (no connection): then the mark stays until the day is here, or no screen shows it.
              const settled = () => {
                const day = qc.getQueryCache().find({ queryKey });
                if (day && day.state.data === undefined && day.getObserversCount() > 0)
                  return false;
                landed = landed.filter((l) => l !== mine);
                reload();
                return true;
              };
              if (settled()) return;
              const hash = qc.getQueryCache().find({ queryKey })?.queryHash;
              const stop = qc.getQueryCache().subscribe((e) => {
                if (e.query.queryHash !== hash) return;
                if (!['updated', 'removed', 'observerRemoved'].includes(e.type)) return;
                if (settled()) stop();
              });
              stops.push(stop);
            });
        }
      }
      reload();
      if (op) refresh(uid, op);
      return;
    }
    reload();
    if (uid === state.owner) publish({ ...state, dropped: state.dropped + 1 });
    // A refused write: read again everything it would have changed (web: log, analytics, debt and its history).
    if (op) refresh(uid, op);
  };

  /** Opens the outbox once and starts following it and the account. */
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

  async function queue(
    build: (
      uid: string,
      at: Date
    ) => { op: Parameters<Outbox['replaceKeyed']>[0]; merge: (earlier: unknown) => unknown }
  ): Promise<string | null> {
    // A guest's marks are not sent anywhere (as on the website); a guest tracker is not part of this task.
    const uid = deps.account();
    if (!uid) return null;
    const at = deps.now();
    const o = await start();
    const { op, merge } = build(uid, at);
    const id = o.replaceKeyed(op, merge);
    reload();
    void o.flush();
    return id;
  }

  return {
    start,

    /** Done / Kaza / Miss / clear on one prayer of `vars.date`. Resolves to the op id, or null for a guest. */
    markPrayer(vars: UpdatePrayerVars): Promise<string | null> {
      return queue((uid, at) => {
        const op = prayerOp(uid, vars, at);
        return { op, merge: keepFirstPrayedAt(op.body) };
      });
    },

    /** The day's nafl: done or not, which prayers, how many rakat. */
    setNafl(vars: UpdateNaflVars): Promise<string | null> {
      return queue((uid, at) => {
        const op = naflOp(uid, vars, at);
        return { op, merge: keepFirstCompletedAt(op.body) };
      });
    },

    /** One night's Tahajjud: done or not and how many rakat (the moment only when marked that night). */
    setTahajjud(body: TahajjudBody): Promise<string | null> {
      return queue((uid) => {
        const op = tahajjudOp(uid, body);
        return { op, merge: keepFirstTahajjudAt(op.body) };
      });
    },

    get: (): SalatWritesState => state,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      void start().catch((e: unknown) =>
        console.error('Salat writes could not start', errorName(e))
      );
      return () => listeners.delete(listener);
    },

    /** The person has seen the "could not be saved" message. */
    dismissDropped(): void {
      if (state.dropped > 0) publish({ ...state, dropped: 0 });
    },

    /** For tests. */
    stop(): void {
      stops.splice(0).forEach((s) => s());
    },
  };
}

export type SalatWrites = ReturnType<typeof createSalatWrites>;

let shared: SalatWrites | null = null;

/** The app's salat writes, over the app's one outbox. */
export function salatWrites(): SalatWrites {
  shared ??= createSalatWrites({
    outbox: appOutbox,
    account: queueAccount,
    cacheOwner: getCacheOwner,
    subscribeOwner: subscribeCacheOwner,
    subscribeOutbox: subscribeAppOutbox,
    queryClient: appQueryClient,
    now: () => new Date(),
  });
  return shared;
}

/** For tests: forget the shared store. */
export function resetSalatWritesForTests(): void {
  shared?.stop();
  shared = null;
}
