import { haramFast } from '@bustandeen/core';

import type { NewOp, OutboxOp } from '@/sync/outbox/repo';

import type { FastingCategory, FastingLog, FastingStatus, VoluntaryKind } from '../types';

// Fasting writes as outbox ops (web `hooks/useFasting.ts`: `useUpsertFastingLog`, `useClearFastingLog`,
// `useSetTarawih`, all `coalesce: 'replace'`). Each op carries the whole end state of one fast date or one night,
// worked out at the tap and never again: the last one queued for a key is the one that is sent.

export const FASTING_DOMAIN = 'fasting';
export const LOG_PATH = '/fasting/log';
export const TARAWIH_PATH = '/fasting/tarawih';

/** The person's own Hijri date of a fast's day at the tap, and whether it is certain (P7-02). */
export interface HijriDay {
  year: number;
  month: number;
  day: number;
  certain: boolean;
}

/** What a fast tap sets (`PUT /api/fasting/log`, backend `upsertFastingLogSchema`). Tarawih is never sent here:
 *  the app always uses `PUT /tarawih`, so the server's path for website builds older than v5.194.6 is never taken. */
export interface LogFastVars {
  /** The fast date (core `fastDate`) of the day tapped: captured now, never recomputed. */
  date: string;
  category: FastingCategory;
  /** Voluntary fasts only; the server sets `general` when it is left out. */
  voluntaryKind?: VoluntaryKind;
  /** Nadhr fasts only: one of the person's vows. */
  vowId?: string;
  status: FastingStatus;
  /** Display label only. */
  hijri?: string;
  note?: string;
}

export type LogBody = LogFastVars & { hijriDay: HijriDay };
/** The day's fast removed (`DELETE /api/fasting/log?date=`). The date rides in the body too, so the op can be read
 *  back; the server reads only the query and drops the body. */
export interface ClearBody {
  date: string;
}
export interface TarawihBody {
  /** The night (core `nightDate`), named after the fast that follows it. */
  night: string;
  tarawih: boolean;
}

export type FastingOp =
  | { id: string; kind: 'log'; body: LogBody }
  | { id: string; kind: 'clear'; body: ClearBody }
  | { id: string; kind: 'tarawih'; body: TarawihBody };

export type FastingNewOp = NewOp & { key: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function assertDay(date: string): void {
  // A bug in the caller, never a person's input: the day tapped always has its date.
  if (!DAY.test(date)) throw new Error('A fasting write needs the date of its day');
}

/** The web's keys: one queued op per fast date (a log or a clear) and per night. */
export const logKey = (date: string): string => `fasting:log:${date}`;
export const tarawihKey = (night: string): string => `fasting:tarawih:${night}`;

/** Leaves out keys whose value is undefined (they are not sent). */
function defined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export function logFastOp(owner: string, vars: LogFastVars, hijriDay: HijriDay): FastingNewOp {
  assertDay(vars.date);
  const body: LogBody = defined({
    date: vars.date,
    category: vars.category,
    voluntaryKind: vars.voluntaryKind,
    vowId: vars.vowId,
    status: vars.status,
    hijri: vars.hijri,
    note: vars.note,
    hijriDay,
  });
  return {
    ownerUid: owner,
    domain: FASTING_DOMAIN,
    method: 'PUT',
    path: LOG_PATH,
    body,
    trackingDay: vars.date,
    key: logKey(vars.date),
  };
}

export function clearFastOp(owner: string, date: string): FastingNewOp {
  assertDay(date);
  const body: ClearBody = { date };
  return {
    ownerUid: owner,
    domain: FASTING_DOMAIN,
    method: 'DELETE',
    path: `${LOG_PATH}?date=${date}`,
    body,
    trackingDay: date,
    key: logKey(date),
  };
}

export function tarawihOp(owner: string, body: TarawihBody): FastingNewOp {
  assertDay(body.night);
  return {
    ownerUid: owner,
    domain: FASTING_DOMAIN,
    method: 'PUT',
    path: TARAWIH_PATH,
    body: { night: body.night, tarawih: body.tarawih },
    trackingDay: body.night,
    key: tarawihKey(body.night),
  };
}

/** The fasting op an outbox row holds; null for a row that is not one. */
export function fastingOpOf(
  op: Pick<OutboxOp, 'id' | 'method' | 'path' | 'body'>
): FastingOp | null {
  let body: unknown;
  try {
    body = JSON.parse(op.body);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  if (op.path === LOG_PATH && op.method === 'PUT')
    return { id: op.id, kind: 'log', body: body as LogBody };
  if (op.path.startsWith(`${LOG_PATH}?`) && op.method === 'DELETE')
    return { id: op.id, kind: 'clear', body: body as ClearBody };
  if (op.path === TARAWIH_PATH) return { id: op.id, kind: 'tarawih', body: body as TarawihBody };
  return null;
}

/** The fast date an op is about (a night is named after the fast that follows it). */
export const opDate = (op: FastingOp): string =>
  op.kind === 'tarawih' ? op.body.night : op.body.date;

/** A logged fast as the person should see it right after the tap. A tarawih mark kept on an older row stays. */
function logAfter(old: FastingLog | null | undefined, b: LogBody): FastingLog {
  return defined<FastingLog>({
    _id: old?._id,
    date: b.date,
    category: b.category,
    voluntaryKind: b.category === 'voluntary' ? (b.voluntaryKind ?? 'general') : undefined,
    vowId: b.category === 'nadhr' ? b.vowId : undefined,
    status: b.status,
    hijri: b.hijri,
    note: b.note,
    tarawih: old?.tarawih,
  });
}

/** One fast date as the person should see it: the server's answer (null = no fast, undefined = not read) with
 *  their unsent log or clear for that date laid over it. */
export function logAsShown(
  server: FastingLog | null | undefined,
  date: string,
  ops: readonly FastingOp[]
): FastingLog | null | undefined {
  let out = server;
  for (const op of ops) {
    if (op.kind === 'tarawih' || op.body.date !== date) continue;
    out = op.kind === 'log' ? logAfter(out, op.body) : null;
  }
  return out;
}

/** A run of logs (history, oldest first) with the unsent logs and clears laid over it. Only dates within
 *  `from`..`to` are added, so a queued fast outside the window does not appear in it. */
export function historyAsShown(
  server: readonly FastingLog[] | undefined,
  ops: readonly FastingOp[],
  from: string,
  to: string
): FastingLog[] | undefined {
  const mine = ops.filter((o) => o.kind !== 'tarawih' && opDate(o) >= from && opDate(o) <= to);
  if (!server) return undefined;
  if (mine.length === 0) return server as FastingLog[];
  const byDate = new Map(server.map((l) => [l.date, l] as const));
  for (const op of mine) {
    const date = opDate(op);
    const next = logAsShown(byDate.get(date) ?? null, date, [op]);
    if (next) byDate.set(date, next);
    else byDate.delete(date);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The tarawih nights (newest first) with the unsent marks laid over them (web `useSetTarawih` `onMutate`). */
export function tarawihAsShown(
  server: readonly string[] | undefined,
  ops: readonly FastingOp[]
): string[] | undefined {
  const mine = ops.filter(
    (o): o is Extract<FastingOp, { kind: 'tarawih' }> => o.kind === 'tarawih'
  );
  if (mine.length === 0) return server as string[] | undefined;
  const nights = new Set(server ?? []);
  for (const op of mine) {
    if (op.body.tarawih) nights.add(op.body.night);
    else nights.delete(op.body.night);
  }
  return [...nights].sort().reverse();
}

/** What to read again once an op is on the server, or refused (web `onSettled`). */
export function partsToRefresh(op: FastingOp): readonly (readonly unknown[])[] {
  if (op.kind === 'tarawih') return [['tarawih'], ['history'], ['summary']];
  return [['log', op.body.date], ['summary'], ['history']];
}

/**
 * Whether a refused op is the server's `fast_day_haram` refusal (P7-02). The server refuses a fast exactly when the
 * Hijri day it was sent with is certain and ḥarām, the same rule as core's `haramFast`; the op holds that day, so
 * this needs no error text.
 */
export function isHaramRefusal(op: FastingOp): op is Extract<FastingOp, { kind: 'log' }> {
  return op.kind === 'log' && op.body.hijriDay.certain && haramFast(op.body.hijriDay) !== null;
}
