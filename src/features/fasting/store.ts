import { resolveHijriDay } from '@bustandeen/core';
import type { QueryClient } from '@tanstack/react-query';

import { readHijriInputs } from '@/features/hijri/logic/inputs';
import { openDay } from '@/features/hijri/logic/openDay';
import { prefStore } from '@/lib/prefs';
import {
  getCacheOwner,
  ownedKey,
  queryClient as appQueryClient,
  subscribeCacheOwner,
} from '@/lib/query';
import { appOutbox, queueAccount, subscribeAppOutbox, type OutboxListener } from '@/sync/appOutbox';
import type { Outbox } from '@/sync/outbox/engine';

import {
  clearFastOp,
  FASTING_DOMAIN,
  fastingOpOf,
  isHaramRefusal,
  logAsShown,
  logFastOp,
  partsToRefresh,
  tarawihAsShown,
  tarawihOp,
  type FastingNewOp,
  type FastingOp,
  type HijriDay,
  type LogFastVars,
  type TarawihBody,
} from './logic/writes';
import type { FastingLog } from './types';

// Fasting writes (P7-04), as the salat writes (P4-04): a tap is saved in the outbox first, in place of a waiting tap
// on the same fast date or night, and shown at once (the screen lays the account's unsent ops over the server's
// copy, read from the outbox table, so they are still there after the app is killed). Once an op is on the server
// what it changed is read again. A refused op is dropped from the screen and the person is told; a fast refused
// because its day is ḥarām (P7-02) is told as that, with its date.

export interface FastingWritesState {
  /** Whose ops these are (the account whose cache is shown); null for a guest. */
  owner: string | null;
  /** Unsent ops, oldest first. */
  ops: readonly FastingOp[];
  /** Changes that will not reach the server since the person last saw the message (ḥarām refusals not counted). */
  dropped: number;
  /** What the last of them was, for the message. */
  droppedKind: FastingOp['kind'] | null;
  /** Fast dates the server refused because the person's own certain Hijri date makes them ḥarām, not yet seen. */
  haramRefused: readonly string[];
}

export interface FastingWritesDeps {
  outbox: () => Promise<Outbox>;
  /** The account writes are queued for (signed in; sent once the server has confirmed it), else null. */
  account: () => string | null;
  /** The account whose server copy the cache holds. */
  cacheOwner: () => string | null;
  subscribeOwner: (listener: () => void) => () => void;
  subscribeOutbox: (listener: OutboxListener) => () => void;
  queryClient: () => QueryClient;
  /** The person's own Hijri date of a fast date, from their settings now. */
  hijriDayOf: (date: string) => HijriDay;
}

const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

/** The Hijri date of a fast's day under the person's choice, their country's records, then Umm al-Qura. A fast is
 *  kept by day, so its Islamic day is its civil date (the web's `getHijriOffsetSource(ymdNoon(date))`). */
export function hijriDayOfFast(date: string): HijriDay {
  const inputs = readHijriInputs(prefStore);
  const { hijri, certain } = resolveHijriDay({ ...inputs, day: date });
  return {
    year: hijri.year,
    month: hijri.month,
    day: hijri.day,
    // Core calls the person's own adjustment certain; a possible 30th is not, or that fast would be refused as Eid.
    certain: certain && openDay(inputs, date) === null,
  };
}

export function createFastingWrites(deps: FastingWritesDeps) {
  let outbox: Outbox | null = null;
  let starting: Promise<Outbox> | null = null;
  let state: FastingWritesState = {
    owner: null,
    ops: [],
    dropped: 0,
    droppedKind: null,
    haramRefused: [],
  };
  const listeners = new Set<() => void>();
  const stops: (() => void)[] = [];

  const publish = (next: FastingWritesState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  function reload(): void {
    const owner = deps.cacheOwner();
    const ops =
      outbox && owner
        ? outbox
            .unsentOps(owner, FASTING_DOMAIN)
            .map(fastingOpOf)
            .filter((o): o is FastingOp => o !== null)
        : [];
    const same = owner === state.owner;
    publish({
      owner,
      ops,
      dropped: same ? state.dropped : 0,
      droppedKind: same ? state.droppedKind : null,
      haramRefused: same ? state.haramRefused : [],
    });
  }

  const refresh = (uid: string, op: FastingOp) => {
    const qc = deps.queryClient();
    for (const part of partsToRefresh(op)) {
      void qc.invalidateQueries({ queryKey: ownedKey(uid, FASTING_DOMAIN, ...part) });
    }
  };

  const onOutbox: OutboxListener = (event) => {
    if (event.op.domain !== FASTING_DOMAIN) return;
    const op = fastingOpOf(event.op);
    const uid = event.op.ownerUid;
    if (event.type === 'sent') {
      // Keep what the person sees until the fresh copy comes (the web's optimistic cache stays the same way).
      if (op?.kind === 'tarawih') {
        deps
          .queryClient()
          .setQueryData<string[]>(ownedKey(uid, FASTING_DOMAIN, 'tarawih'), (old) =>
            tarawihAsShown(old, [op])
          );
      } else if (op) {
        deps
          .queryClient()
          .setQueryData<FastingLog | null>(
            ownedKey(uid, FASTING_DOMAIN, 'log', op.body.date),
            (old) => logAsShown(old, op.body.date, [op]) ?? null
          );
      }
      reload();
      if (op) refresh(uid, op);
      // Whether she completed the fast of the day her period began decides if it is to be made up: the server has just
      // been told, so her days are read again. Nobody else has such a query.
      if (op && op.kind !== 'tarawih')
        void deps.queryClient().invalidateQueries({ queryKey: ownedKey(uid, 'cycle') });
      return;
    }
    reload();
    if (uid === state.owner) {
      if (op && event.state === 'failed' && isHaramRefusal(op)) {
        const { date } = op.body;
        publish({
          ...state,
          haramRefused: [...state.haramRefused.filter((d) => d !== date), date],
        });
      } else {
        publish({ ...state, dropped: state.dropped + 1, droppedKind: op?.kind ?? null });
      }
    }
    if (op) refresh(uid, op);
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

  async function queue(build: (uid: string) => FastingNewOp): Promise<string | null> {
    // Fasting needs an account, as on the website: a guest's tap is not queued (the screen asks to sign in).
    const uid = deps.account();
    if (!uid) return null;
    // Built before the outbox opens: the op holds the day as it was at the tap.
    const op = build(uid);
    const o = await start();
    const id = o.replaceKeyed(op);
    reload();
    void o.flush();
    return id;
  }

  return {
    start,

    /** Log or change the fast of `vars.date` (any category and status). Resolves to the op id, or null for a
     *  guest. Carries the person's own Hijri date of that day as it is now. */
    logFast(vars: LogFastVars): Promise<string | null> {
      return queue((uid) => logFastOp(uid, vars, deps.hijriDayOf(vars.date)));
    },

    /** Remove the fast of a date. */
    clearFast(date: string): Promise<string | null> {
      return queue((uid) => clearFastOp(uid, date));
    },

    /** Mark or un-mark tarawih for a night. Never makes, changes or removes a fast. */
    setTarawih(body: TarawihBody): Promise<string | null> {
      return queue((uid) => tarawihOp(uid, body));
    },

    get: (): FastingWritesState => state,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      void start().catch((e: unknown) =>
        console.error('Fasting writes could not start', errorName(e))
      );
      return () => listeners.delete(listener);
    },

    /** The person has seen the "could not be saved" message. */
    dismissDropped(): void {
      if (state.dropped > 0) publish({ ...state, dropped: 0, droppedKind: null });
    },

    /** The person has seen the "not allowed on this day" message. */
    dismissHaramRefused(): void {
      if (state.haramRefused.length > 0) publish({ ...state, haramRefused: [] });
    },

    /** For tests. */
    stop(): void {
      stops.splice(0).forEach((s) => s());
    },
  };
}

export type FastingWrites = ReturnType<typeof createFastingWrites>;

let shared: FastingWrites | null = null;

/** The app's fasting writes, over the app's one outbox. */
export function fastingWrites(): FastingWrites {
  shared ??= createFastingWrites({
    outbox: appOutbox,
    account: queueAccount,
    cacheOwner: getCacheOwner,
    subscribeOwner: subscribeCacheOwner,
    subscribeOutbox: subscribeAppOutbox,
    queryClient: appQueryClient,
    hijriDayOf: hijriDayOfFast,
  });
  return shared;
}

/** For tests: forget the shared store. */
export function resetFastingWritesForTests(): void {
  shared?.stop();
  shared = null;
}
