import { placeNoonTs } from '@bustandeen/core';
import { createOutboxRepo } from '@/sync/outbox/repo';

import { addDays } from '../logic/day';
import { LOCAL_OWNER, type SqlRunner, type UnsentRow } from './repo';

// Zikr counts on their way to the server. Unsent rows become queued batches in ONE transaction, so a count is
// always in exactly one place: unsent, queued, or on the server.

export const BATCH_PATH = '/zikr/increment/batch';
const DOMAIN = 'zikr';
/** Server limits (web `zikr.schemas.ts`). */
const MAX_AMOUNT = 10_000;
const MAX_ENTRIES = 100;
/** Guest counts older than this stay on the phone: the server refuses them. */
const GUEST_DAYS_BACK = 2;

export interface SyncClock {
  now: number;
  /** The current day (see logic/day.ts). */
  today: string;
  /** Minutes east of UTC. */
  timezoneOffset: number;
}

interface Increment {
  zikrType: string;
  amount: number;
  ts: number;
  realTs?: number;
  startTs?: number;
  untimedAmount: number;
}

interface BatchBody {
  increments: Increment[];
  timezoneOffset: number;
  today: string;
}

/** Midday of the day on the saved place's clock (the phone's without one), so the server, which reads the day from
 *  this time and the place's offset, files the batch under that day (web `buildBatch` uses `placeNoonTs`). Noon on
 *  the phone's clock was a day off when the phone and the place are more than 12 hours apart (P5-07 parity). */
export function noonTs(day: string): number {
  return placeNoonTs(day);
}

/** One row as entries the server accepts (an amount over its limit is split). */
function toIncrements(row: UnsentRow, now: number): Increment[] {
  const out: Increment[] = [];
  let amount = row.amount;
  let untimed = row.untimedAmount;
  const clamp = (n: number) => Math.max(-MAX_AMOUNT, Math.min(MAX_AMOUNT, n));
  while (amount !== 0) {
    const part = clamp(amount);
    const untimedPart = clamp(untimed);
    const realTs = Math.min(row.lastTs ?? now, now);
    out.push({
      zikrType: row.zikrType,
      amount: part,
      ts: noonTs(row.day),
      realTs,
      ...(row.firstTs === null ? {} : { startTs: Math.min(row.firstTs, realTs) }),
      untimedAmount: untimedPart,
    });
    amount -= part;
    untimed -= untimedPart;
  }
  return out;
}

/** The counts inside a queued batch, for telling the person what waits. */
export function batchCounts(op: { domain: string; body: string }): number | null {
  if (op.domain !== DOMAIN) return null;
  const { increments } = JSON.parse(op.body) as BatchBody;
  return increments.reduce((sum, i) => sum + Math.abs(i.amount), 0);
}

export function createZikrSyncRepo(db: SqlRunner, newId: () => string) {
  const outbox = createOutboxRepo(db);

  const unsent = (owner: string): UnsentRow[] =>
    db.all<UnsentRow>(
      `SELECT day, zikr_type AS zikrType, amount, untimed_amount AS untimedAmount,
              first_ts AS firstTs, last_ts AS lastTs
       FROM zikr_unsent WHERE owner_uid = ? AND amount != 0 ORDER BY day, zikr_type`,
      [owner]
    );

  /** Inside a transaction. */
  const queue = (owner: string, rows: UnsentRow[], clock: SyncClock): number => {
    let queued = 0;
    for (const day of new Set(rows.map((r) => r.day))) {
      const entries = rows.filter((r) => r.day === day).flatMap((r) => toIncrements(r, clock.now));
      for (let i = 0; i < entries.length; i += MAX_ENTRIES) {
        const body: BatchBody = {
          increments: entries.slice(i, i + MAX_ENTRIES),
          timezoneOffset: clock.timezoneOffset,
          today: day,
        };
        outbox.insert(
          {
            ownerUid: owner,
            domain: DOMAIN,
            method: 'POST',
            path: BATCH_PATH,
            body,
            trackingDay: day,
          },
          newId(),
          clock.now
        );
        queued += 1;
      }
    }
    return queued;
  };

  const guestRows = (today: string): UnsentRow[] => {
    const oldest = addDays(today, -GUEST_DAYS_BACK);
    return unsent(LOCAL_OWNER).filter((r) => r.day >= oldest && r.day <= today && r.amount > 0);
  };

  return {
    /** Moves everything unsent into the queue. Returns how many batches that made. */
    stage(owner: string, clock: SyncClock): number {
      let queued = 0;
      db.transaction(() => {
        queued = queue(owner, unsent(owner), clock);
        db.run(`DELETE FROM zikr_unsent WHERE owner_uid = ?`, [owner]);
      });
      return queued;
    },

    /**
     * Batches counted while the phone's date was ahead carry a day that has not come; the server refuses
     * them. Once the date is right again they move to today, under the same op id (web: the taps go back
     * to `pending` and are sent as the right day).
     */
    redateFuture(owner: string, clock: SyncClock): void {
      const latest = addDays(clock.today, 1);
      const ops = outbox
        .list(owner)
        .filter(
          (o) =>
            o.domain === DOMAIN &&
            o.state === 'pending' &&
            o.trackingDay !== null &&
            o.trackingDay > latest
        );
      if (ops.length === 0) return;
      db.transaction(() => {
        for (const op of ops) {
          const old = JSON.parse(op.body) as BatchBody;
          const body: BatchBody = {
            timezoneOffset: clock.timezoneOffset,
            today: clock.today,
            increments: old.increments.map(({ zikrType, amount, untimedAmount }) => ({
              zikrType,
              amount,
              untimedAmount,
              ts: noonTs(clock.today),
              realTs: clock.now,
            })),
          };
          db.run(`UPDATE outbox SET body = ?, tracking_day = ?, created_at = ? WHERE id = ?`, [
            JSON.stringify(body),
            clock.today,
            clock.now,
            op.id,
          ]);
        }
      });
    },

    /** Counts not in a batch yet. */
    unstaged: (owner: string): number =>
      unsent(owner).reduce((sum, r) => sum + Math.abs(r.amount), 0),

    /** Batches still on their way. */
    queued: (owner: string): number =>
      outbox
        .list(owner)
        .filter((o) => o.domain === DOMAIN && (o.state === 'pending' || o.state === 'sending'))
        .length,

    /** Batches the server refused; kept on the phone. */
    refused: (owner: string): number =>
      outbox
        .list(owner)
        .filter((o) => o.domain === DOMAIN && (o.state === 'failed' || o.state === 'dead')).length,

    /** True when a refused batch belongs to this day: the server's numbers would hide those counts. */
    refusedOn: (owner: string, day: string): boolean =>
      outbox
        .list(owner)
        .some(
          (o) =>
            o.domain === DOMAIN &&
            o.trackingDay === day &&
            (o.state === 'failed' || o.state === 'dead')
        ),

    /**
     * Today's counts from the server plus what is not sent yet. Only call with nothing queued: a queued
     * batch may already be in the server's numbers.
     */
    applyServerDay(owner: string, day: string, perType: Record<string, number>, now: number): void {
      db.transaction(() => {
        const waiting = new Map(
          unsent(owner)
            .filter((r) => r.day === day)
            .map((r) => [r.zikrType, r.amount])
        );
        const local = new Map(
          db
            .all<{ zikrType: string; count: number; shown: number }>(
              `SELECT zikr_type AS zikrType, count, shown FROM zikr_day WHERE owner_uid = ? AND day = ?`,
              [owner, day]
            )
            .map((r) => [r.zikrType, r])
        );
        for (const type of new Set([...Object.keys(perType), ...waiting.keys(), ...local.keys()])) {
          const count = Math.max(0, (perType[type] ?? 0) + (waiting.get(type) ?? 0));
          const row = local.get(type);
          if (!row && count === 0) continue;
          // The counter on screen follows the day's count unless the person reset it.
          const shown = !row || row.shown === row.count ? count : Math.min(row.shown, count);
          db.run(
            `INSERT INTO zikr_day (owner_uid, day, zikr_type, count, shown, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (owner_uid, day, zikr_type) DO UPDATE SET
               count = excluded.count, shown = excluded.shown, updated_at = excluded.updated_at`,
            [owner, day, type, count, shown, now]
          );
        }
      });
    },

    /** Guest counts that can still be added to an account, and a signature of exactly these counts. */
    guestOffer(today: string): { total: number; signature: string } {
      const rows = guestRows(today);
      return {
        total: rows.reduce((sum, r) => sum + r.amount, 0),
        signature: rows.map((r) => `${r.day}|${r.zikrType}|${r.amount}`).join(','),
      };
    },

    /** The person said yes: the offered guest counts move to the account, once. */
    adoptGuest(owner: string, clock: SyncClock): void {
      db.transaction(() => {
        const rows = guestRows(clock.today);
        queue(owner, rows, clock);
        for (const r of rows) {
          db.run(
            `INSERT INTO zikr_day (owner_uid, day, zikr_type, count, shown, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (owner_uid, day, zikr_type) DO UPDATE SET
               count = count + excluded.count, shown = shown + excluded.shown,
               updated_at = excluded.updated_at`,
            [owner, r.day, r.zikrType, r.amount, r.amount, clock.now]
          );
          for (const table of ['zikr_unsent', 'zikr_day']) {
            db.run(`DELETE FROM ${table} WHERE owner_uid = ? AND day = ? AND zikr_type = ?`, [
              LOCAL_OWNER,
              r.day,
              r.zikrType,
            ]);
          }
        }
      });
    },
  };
}

export type ZikrSyncRepo = ReturnType<typeof createZikrSyncRepo>;
