// Storage of queued writes: table `outbox` (src/db/schema.ts). Plain SQL over a small runner, so the same
// code runs on the encrypted database on the phone and on Node's SQLite in tests.

export interface SqlRunner {
  run: (sql: string, params?: readonly (string | number | null)[]) => void;
  all: <T>(sql: string, params?: readonly (string | number | null)[]) => T[];
  transaction: (fn: () => void) => void;
}

export interface NewOp {
  ownerUid: string;
  domain: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body: unknown;
  /** The day the person acted on, captured now and never recomputed. */
  trackingDay?: string;
  /** The one thing a set-semantics write sets (for example `prayer:2026-12-07:fajr`); see `replaceKeyed`. */
  key?: string;
}

export interface OutboxOp {
  id: string;
  ownerUid: string;
  domain: string;
  method: NewOp['method'];
  path: string;
  /** JSON. */
  body: string;
  trackingDay: string | null;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number | null;
  state: 'pending' | 'sending' | 'failed' | 'dead';
  lastError: string | null;
  key: string | null;
}

const COLUMNS = `id, owner_uid AS ownerUid, domain, method, path, body, tracking_day AS trackingDay,
  created_at AS createdAt, attempts, next_attempt_at AS nextAttemptAt, state, last_error AS lastError,
  op_key AS key`;

export function createOutboxRepo(db: SqlRunner) {
  /** Inside the caller's transaction when there is one, so the write and its local effect are one step. */
  const insert = (op: NewOp, id: string, now: number): void => {
    db.run(
      `INSERT INTO outbox (id, owner_uid, domain, method, path, body, tracking_day, created_at, state, op_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        id,
        op.ownerUid,
        op.domain,
        op.method,
        op.path,
        JSON.stringify(op.body),
        op.trackingDay ?? null,
        now,
        op.key ?? null,
      ]
    );
  };

  return {
    insert,

    /**
     * For a setting where only the latest value matters (set semantics): the waiting ops of the domain go and
     * this one takes their place, in one step. One already on its way stays; the new one follows it.
     */
    replace(op: NewOp, id: string, now: number): void {
      db.transaction(() => {
        db.run(`DELETE FROM outbox WHERE owner_uid = ? AND domain = ? AND state = 'pending'`, [
          op.ownerUid,
          op.domain,
        ]);
        insert(op, id, now);
      });
    },

    /**
     * For a set-semantics write of one thing inside a domain (one prayer of one day): the account's waiting op
     * with the same key goes and this one takes its place, in one step; other keys keep their place. One already
     * on its way stays and the new one follows it. `merge` sees the body of the latest unsent op with the key
     * (waiting or on its way), if any, and returns the body to store (the web's `keepFirstMoment`).
     */
    replaceKeyed(
      op: NewOp & { key: string },
      id: string,
      now: number,
      merge?: (earlier: unknown) => unknown
    ): void {
      db.transaction(() => {
        const earlier = db.all<{ body: string }>(
          `SELECT body FROM outbox WHERE owner_uid = ? AND domain = ? AND op_key = ?
           AND state IN ('pending', 'sending') ORDER BY rowid DESC LIMIT 1`,
          [op.ownerUid, op.domain, op.key]
        )[0];
        db.run(
          `DELETE FROM outbox WHERE owner_uid = ? AND domain = ? AND op_key = ? AND state = 'pending'`,
          [op.ownerUid, op.domain, op.key]
        );
        const body = earlier && merge ? merge(JSON.parse(earlier.body) as unknown) : op.body;
        insert({ ...op, body }, id, now);
      });
    },

    /** The account's writes of the domain not yet on the server, oldest first: what the screen lays over the
     *  server's copy until they are sent. */
    unsentOps(owner: string, domain: string): OutboxOp[] {
      return db.all<OutboxOp>(
        `SELECT ${COLUMNS} FROM outbox WHERE owner_uid = ? AND domain = ?
         AND state IN ('pending', 'sending') ORDER BY rowid`,
        [owner, domain]
      );
    },

    /** The account's writes of the domain that will not go through (refused, or too old), oldest first. */
    refusedOps(owner: string, domain: string): OutboxOp[] {
      return db.all<OutboxOp>(
        `SELECT ${COLUMNS} FROM outbox WHERE owner_uid = ? AND domain = ?
         AND state IN ('failed', 'dead') ORDER BY rowid`,
        [owner, domain]
      );
    },

    /** The person has replaced or given up a refused write of this thing. */
    forgetRefused(owner: string, domain: string, key: string): void {
      db.run(
        `DELETE FROM outbox WHERE owner_uid = ? AND domain = ? AND op_key = ?
         AND state IN ('failed', 'dead')`,
        [owner, domain, key]
      );
    },

    /** Every refused write of the domain: the person has seen that they were not saved. */
    forgetAllRefused(owner: string, domain: string): void {
      db.run(
        `DELETE FROM outbox WHERE owner_uid = ? AND domain = ? AND state IN ('failed', 'dead')`,
        [owner, domain]
      );
    },

    /** Closes a private write in one step: what was in it goes, with the waiting writes that rest on it. The empty row
     *  only remembers that the person has to be told. */
    closeEmptied(
      id: string,
      state: 'failed' | 'dead',
      error: string,
      now: number,
      alsoDrop: readonly string[]
    ): void {
      db.transaction(() => {
        db.run(
          `UPDATE outbox SET state = ?, last_error = ?, next_attempt_at = ?, body = '{}', op_key = NULL,
           tracking_day = NULL WHERE id = ?`,
          [state, error, now, id]
        );
        for (const other of alsoDrop)
          db.run(`DELETE FROM outbox WHERE id = ? AND state = 'pending'`, [other]);
      });
    },

    /** Writes of the domain not yet on the server (waiting or on their way). */
    unsent(owner: string, domain: string): number {
      return (
        db.all<{ n: number }>(
          `SELECT COUNT(*) AS n FROM outbox WHERE owner_uid = ? AND domain = ?
           AND state IN ('pending', 'sending')`,
          [owner, domain]
        )[0]?.n ?? 0
      );
    },

    /** All the account's writes not yet on the server, of every domain, oldest first. */
    allUnsent(owner: string): OutboxOp[] {
      return db.all<OutboxOp>(
        `SELECT ${COLUMNS} FROM outbox WHERE owner_uid = ? AND state IN ('pending', 'sending')
         ORDER BY rowid`,
        [owner]
      );
    },

    /** The person asked to send now: writes waiting for their next try are due at once. */
    retryNow(owner: string): void {
      db.run(`UPDATE outbox SET next_attempt_at = NULL WHERE owner_uid = ? AND state = 'pending'`, [
        owner,
      ]);
    },

    /** Ops cut off by an app kill go back in the queue under the same id; the server drops repeats. */
    recover(): void {
      db.run(`UPDATE outbox SET state = 'pending' WHERE state = 'sending'`);
    },

    domains(owner: string): string[] {
      return db
        .all<{
          domain: string;
        }>(
          `SELECT domain FROM outbox WHERE owner_uid = ? AND state = 'pending' GROUP BY domain ORDER BY MIN(rowid)`,
          [owner]
        )
        .map((r) => r.domain);
    },

    /** The oldest waiting op. `rowid` is insertion order, which a changed clock cannot reorder. */
    next(owner: string, domain: string): OutboxOp | undefined {
      return db.all<OutboxOp>(
        `SELECT ${COLUMNS} FROM outbox WHERE owner_uid = ? AND domain = ? AND state = 'pending'
         ORDER BY rowid LIMIT 1`,
        [owner, domain]
      )[0];
    },

    /** Takes back one waiting op. One already on its way stays. */
    discard(id: string): void {
      db.run(`DELETE FROM outbox WHERE id = ? AND state = 'pending'`, [id]);
    },

    /** A new body for a waiting op; its id, age, tries and place stay. */
    rewrite(id: string, body: unknown): void {
      db.run(`UPDATE outbox SET body = ? WHERE id = ? AND state = 'pending'`, [
        JSON.stringify(body),
        id,
      ]);
    },

    sending(id: string): void {
      db.run(`UPDATE outbox SET state = 'sending' WHERE id = ?`, [id]);
    },

    done(id: string): void {
      db.run(`DELETE FROM outbox WHERE id = ?`, [id]);
    },

    /** Back in the queue after a failed try. */
    retry(id: string, nextAttemptAt: number, error: string): void {
      db.run(
        `UPDATE outbox SET state = 'pending', attempts = attempts + 1, next_attempt_at = ?, last_error = ?
         WHERE id = ?`,
        [nextAttemptAt, error, id]
      );
    },

    /** Back in the queue, not counted as a try. */
    release(id: string, error: string): void {
      db.run(
        `UPDATE outbox SET state = 'pending', next_attempt_at = NULL, last_error = ? WHERE id = ?`,
        [error, id]
      );
    },

    /** Given up. It has no next try, so `next_attempt_at` keeps when this happened (see `forgetOldRefused`). */
    close(id: string, state: 'failed' | 'dead', error: string, now: number): void {
      db.run(`UPDATE outbox SET state = ?, last_error = ?, next_attempt_at = ? WHERE id = ?`, [
        state,
        error,
        now,
        id,
      ]);
    },

    /** Deletes every account's writes given up before `before`, except those sent to `keepPaths`. One closed by an
     *  earlier version has only its last retry time, or else the time it was made. The later of
     *  the two counts, should the phone's clock have been behind when it was closed. */
    forgetOldRefused(before: number, keepPaths: readonly string[]): void {
      db.run(
        `DELETE FROM outbox WHERE state IN ('failed', 'dead')
         AND MAX(COALESCE(next_attempt_at, 0), created_at) < ?
         ${keepPaths.length > 0 ? `AND path NOT IN (${keepPaths.map(() => '?').join(', ')})` : ''}`,
        [before, ...keepPaths]
      );
    },

    /** Deletes the waiting writes that accounts other than `current` made before `before`, except those sent to
     *  `keepPaths`. */
    forgetExpiredOfOthers(
      current: string | null,
      before: number,
      keepPaths: readonly string[]
    ): void {
      db.run(
        `DELETE FROM outbox WHERE state IN ('pending', 'sending') AND owner_uid != ? AND created_at < ?
         ${keepPaths.length > 0 ? `AND path NOT IN (${keepPaths.map(() => '?').join(', ')})` : ''}`,
        [current ?? '', before, ...keepPaths]
      );
    },

    list(owner: string): OutboxOp[] {
      return db.all<OutboxOp>(`SELECT ${COLUMNS} FROM outbox WHERE owner_uid = ? ORDER BY rowid`, [
        owner,
      ]);
    },

    /** How many writes of other accounts wait on this phone (the calm notice of doc 04 section 4). */
    foreignCount(owner: string): number {
      return (
        db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM outbox WHERE owner_uid != ?`, [owner])[0]
          ?.n ?? 0
      );
    },
  };
}

export type OutboxRepo = ReturnType<typeof createOutboxRepo>;
