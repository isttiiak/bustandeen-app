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
}

const COLUMNS = `id, owner_uid AS ownerUid, domain, method, path, body, tracking_day AS trackingDay,
  created_at AS createdAt, attempts, next_attempt_at AS nextAttemptAt, state, last_error AS lastError`;

export function createOutboxRepo(db: SqlRunner) {
  /** Inside the caller's transaction when there is one, so the write and its local effect are one step. */
  const insert = (op: NewOp, id: string, now: number): void => {
    db.run(
      `INSERT INTO outbox (id, owner_uid, domain, method, path, body, tracking_day, created_at, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        id,
        op.ownerUid,
        op.domain,
        op.method,
        op.path,
        JSON.stringify(op.body),
        op.trackingDay ?? null,
        now,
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

    close(id: string, state: 'failed' | 'dead', error: string): void {
      db.run(`UPDATE outbox SET state = ?, last_error = ? WHERE id = ?`, [state, error, id]);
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
