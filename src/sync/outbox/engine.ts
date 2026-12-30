import type { RequestOptions } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

import type { NewOp, OutboxOp, OutboxRepo } from './repo';
import { backoffMs, isTooOld, KEEP_REFUSED_MS, outcomeOf, type Outcome } from './rules';

// Sends queued writes: one at a time, oldest first inside a domain. A domain that has to wait does not hold
// up the others; a pause (sign-in, wrong date, another account) stops the whole run.

export interface OutboxDeps {
  repo: OutboxRepo;
  request: (path: string, opts: RequestOptions) => Promise<unknown>;
  /** The signed-in account, or null for a guest. */
  owner: () => string | null;
  newId: () => string;
  now: () => number;
  /** Before a run sends anything: a write whose body must be current can be rewritten here. */
  beforeRun?: (owner: string) => void;
  /** While true nothing is sent and nothing ages out; every write stays queued. */
  held?: () => boolean;
  /** How long this write may wait; left out: `MAX_OP_AGE_MS`. */
  maxAgeMs?: (op: OutboxOp) => number;
  /** For a private domain: the waiting writes that must not be sent once `op` is refused. The refused write itself is
   *  then emptied at once, whether or not a screen listens. Null: an ordinary write, kept as it is. */
  emptied?: (op: OutboxOp, waiting: readonly OutboxOp[]) => readonly string[] | null;
  onSent?: (op: OutboxOp) => void;
  /** The write will not go through: undo its optimistic effect and tell the person. */
  onGivenUp?: (op: OutboxOp, state: 'failed' | 'dead') => void;
  onPaused?: (why: 'auth' | 'clock') => void;
  /** After every flush, whoever called it: the app sets its retry timer here (P4-16). */
  onFlushed?: () => void;
}

const errorLabel = (e: unknown): string => (e instanceof Error ? e.message : 'unknown');

export function createOutbox(deps: OutboxDeps) {
  const { repo } = deps;
  let running: Promise<void> | null = null;
  let again = false;

  /** Callbacks belong to the UI: one that throws must not stop the queue. */
  const tell = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      console.error('Outbox listener failed', e instanceof Error ? e.name : 'unknown');
    }
  };

  const giveUp = (op: OutboxOp, state: 'failed' | 'dead', why: string) => {
    const waiting = repo.unsentOps(op.ownerUid, op.domain).filter((o) => o.id !== op.id);
    const alsoDrop = deps.emptied?.(op, waiting) ?? null;
    if (alsoDrop) repo.closeEmptied(op.id, state, why, deps.now(), alsoDrop);
    else repo.close(op.id, state, why, deps.now());
    tell(() => deps.onGivenUp?.(op, state));
  };

  /** 'go' = next op; 'wait' = leave this domain; 'stop' = end the run. */
  async function attempt(op: OutboxOp): Promise<'go' | 'wait' | 'stop'> {
    repo.sending(op.id);
    let outcome: Outcome;
    let error: unknown;
    try {
      await deps.request(op.path, {
        method: op.method,
        body: JSON.parse(op.body) as unknown,
        opId: op.id,
        asUid: op.ownerUid,
      });
      repo.done(op.id);
      tell(() => deps.onSent?.(op));
      return 'go';
    } catch (e) {
      error = e;
      outcome = outcomeOf(e);
    }
    const label = errorLabel(error);
    switch (outcome) {
      case 'retry': {
        const retryAfter = (error as { retryAfter?: number }).retryAfter;
        const noAnswer = error instanceof ApiError && error.kind === 'network';
        const wait = backoffMs(op.attempts + 1, retryAfter, noAnswer);
        repo.retry(op.id, deps.now() + wait, label);
        return 'wait';
      }
      case 'failed':
      case 'dead':
        giveUp(op, outcome, label);
        return 'go';
      case 'pause_auth':
      case 'pause_clock':
        repo.release(op.id, label);
        tell(() => deps.onPaused?.(outcome === 'pause_auth' ? 'auth' : 'clock'));
        return 'stop';
      case 'stop':
        repo.release(op.id, label);
        return 'stop';
    }
  }

  async function run(): Promise<void> {
    const owner = deps.owner();
    if (!owner || deps.held?.()) return;
    tell(() => deps.beforeRun?.(owner));
    for (const domain of repo.domains(owner)) {
      for (;;) {
        if (deps.owner() !== owner || deps.held?.()) return;
        const op = repo.next(owner, domain);
        if (!op) break;
        const now = deps.now();
        if (isTooOld(op.createdAt, now, deps.maxAgeMs?.(op))) {
          giveUp(op, 'dead', 'too_old');
          continue;
        }
        if (op.nextAttemptAt !== null && op.nextAttemptAt > now) break;
        const step = await attempt(op);
        if (step === 'stop') return;
        if (step === 'wait') break;
      }
    }
  }

  return {
    /** Queues a write and returns its op id. Does not send: call `flush` after the transaction. */
    enqueue(op: NewOp): string {
      const id = deps.newId();
      repo.insert(op, id, deps.now());
      return id;
    },

    /** Queues a set-semantics write in place of the domain's waiting ones (`repo.replace`). Does not send. */
    replace(op: NewOp): string {
      const id = deps.newId();
      repo.replace(op, id, deps.now());
      return id;
    },

    /**
     * Queues a set-semantics write of one thing (`op.key`) in place of the waiting write of the same thing
     * (`repo.replaceKeyed`); `merge` may carry something over from the earlier one. Does not send.
     */
    replaceKeyed(op: NewOp & { key: string }, merge?: (earlier: unknown) => unknown): string {
      const id = deps.newId();
      repo.replaceKeyed(op, id, deps.now(), merge);
      return id;
    },

    /** Writes of the domain not yet on the server. */
    unsent: (owner: string, domain: string) => repo.unsent(owner, domain),

    /** Those writes themselves, oldest first. */
    unsentOps: (owner: string, domain: string) => repo.unsentOps(owner, domain),

    /** Writes that will not go through, oldest first: what the person wrote is still in them. */
    refusedOps: (owner: string, domain: string) => repo.refusedOps(owner, domain),

    /** Drops the refused writes of one thing. */
    forgetRefused: (owner: string, domain: string, key: string) =>
      repo.forgetRefused(owner, domain, key),

    /** Drops every refused write of the domain. */
    forgetAllRefused: (owner: string, domain: string) => repo.forgetAllRefused(owner, domain),

    /** Takes back one waiting write (one already on its way stays). */
    discard: (id: string) => repo.discard(id),

    /** A new body for a waiting write, which keeps its age and place (see `beforeRun`). */
    rewrite: (id: string, body: unknown) => repo.rewrite(id, body),

    /** The account's writes of every domain not yet on the server. */
    allUnsent: (owner: string) => repo.allUnsent(owner),

    /** Makes backed-off writes due at once. Does not send: call `flush` after it. */
    retryNow: (owner: string) => repo.retryNow(owner),

    /**
     * When the next backed-off write is due: the earliest retry time among the first waiting write of each
     * domain, if it is still ahead. Null when nothing is backing off; a paused write (sign-in, date) has no
     * retry time, so it never wakes a timer. The app flushes at this time while it is open (P4-16).
     */
    nextRetryAt(): number | null {
      const owner = deps.owner();
      if (!owner) return null;
      const now = deps.now();
      let due: number | null = null;
      for (const domain of repo.domains(owner)) {
        const at = repo.next(owner, domain)?.nextAttemptAt ?? null;
        if (at !== null && at > now && (due === null || at < due)) due = at;
      }
      return due;
    },

    /** Call once when the app starts, before the first flush. */
    recover: () => repo.recover(),

    /** Deletes writes given up more than 30 days ago, except to `keepPaths`. Call once when the app starts. */
    forgetOldRefused: (keepPaths: readonly string[]) =>
      repo.forgetOldRefused(deps.now() - KEEP_REFUSED_MS, keepPaths),

    /** Sends what is due. Calls during a run are joined into one more run after it. */
    flush(): Promise<void> {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        try {
          do {
            again = false;
            await run();
          } while (again);
          tell(() => deps.onFlushed?.());
        } finally {
          running = null;
        }
      })();
      return running;
    },
  };
}

export type Outbox = ReturnType<typeof createOutbox>;
