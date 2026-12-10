import type { NewOp, OutboxOp } from '@/sync/outbox/repo';

import { emptySalatLog } from './status';

import type {
  JamKind,
  MissedReason,
  NaflEntry,
  NaflType,
  PrayerEntry,
  PrayerId,
  PrayerLocation,
  PrayerStatus,
  SalatLog,
} from '../types';

// Salat writes as outbox ops (web `hooks/useSalatLog.ts` `useUpdatePrayer` / `useUpdateNafl`,
// `utils/salatOutbox.ts`, v5.203.1). Each op carries the full intended state of one prayer (or the day's nafl)
// with the day it belongs to and the moment of the tap; nothing here is worked out again when it is sent.

export const SALAT_DOMAIN = 'salat';
export const PRAYER_PATH = '/salat/prayer';
export const NAFL_PATH = '/salat/nafl';
export const TAHAJJUD_PATH = '/salat/tahajjud';

/** What a tap on a prayer sets (`PATCH /api/salat/prayer`, backend `updatePrayerSchema`). */
export interface UpdatePrayerVars {
  prayer: PrayerId;
  status: PrayerStatus;
  /** The prayer date (CLAUDE.md rule 5) of the row tapped: captured now, never recomputed. */
  date: string;
  location?: PrayerLocation;
  tasbeeh?: boolean;
  ayatulKursi?: boolean;
  windowStart?: string;
  windowEnd?: string;
  missedReason?: MissedReason;
  /** Omitted = unchanged on the server. */
  qasr?: boolean;
  /** Omitted = unchanged; null clears. */
  jam?: JamKind | null;
}

/** What a change of the day's nafl sets (`PATCH /api/salat/nafl`, backend `updateNaflSchema`). */
export interface UpdateNaflVars {
  completed: boolean;
  types: NaflType[];
  rakat: number;
  /** The prayer date the nafl is listed under. */
  date: string;
}

/** One night's Tahajjud (`PUT /api/salat/tahajjud`, backend `setTahajjudSchema`). The whole state of the night:
 *  sending it twice sets the same thing, and the server keeps the night's first moment. */
export interface TahajjudBody {
  /** The night (core `nightDate`), named after the daylight that follows it; never a prayer date. */
  night: string;
  done: boolean;
  rakat: number;
  /** The moment, when it is marked during that night (web `now`). */
  at?: string;
  /** The real date of that moment at the place (core `placeToday`). */
  date?: string;
}

export type PrayerBody = UpdatePrayerVars & { prayedAt: string };
export type NaflBody = UpdateNaflVars & { completedAt: string };

/** A keyed outbox op whose body is known. */
export type SalatNewOp<B> = NewOp & { key: string; body: B };

export type SalatOp =
  | { id: string; kind: 'prayer'; body: PrayerBody }
  | { id: string; kind: 'nafl'; body: NaflBody }
  | { id: string; kind: 'tahajjud'; body: TahajjudBody };

/** The ops of the day's log (prayers and nafl), which carry its prayer date. */
export type DayOp = Exclude<SalatOp, { kind: 'tahajjud' }>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function assertDay(date: string): void {
  // A bug in the caller, never a person's input: the row tapped always has its date.
  if (!DAY.test(date)) throw new Error('A salat write needs the date of its row');
}

/** One queued op per (date, prayer) and per date for nafl (web `opKey`). */
export const prayerKey = (date: string, prayer: PrayerId): string => `prayer:${date}:${prayer}`;
export const naflKey = (date: string): string => `nafl:${date}`;
export const tahajjudKey = (night: string): string => `tahajjud:${night}`;

/** The op of a prayer tap. The web sends a moment with every status, `pending` included. */
export function prayerOp(owner: string, vars: UpdatePrayerVars, at: Date): SalatNewOp<PrayerBody> {
  assertDay(vars.date);
  const body: PrayerBody = { ...vars, prayedAt: at.toISOString() };
  return {
    ownerUid: owner,
    domain: SALAT_DOMAIN,
    method: 'PATCH',
    path: PRAYER_PATH,
    body,
    trackingDay: vars.date,
    key: prayerKey(vars.date, vars.prayer),
  };
}

export function naflOp(owner: string, vars: UpdateNaflVars, at: Date): SalatNewOp<NaflBody> {
  assertDay(vars.date);
  const body: NaflBody = { ...vars, completedAt: at.toISOString() };
  return {
    ownerUid: owner,
    domain: SALAT_DOMAIN,
    method: 'PATCH',
    path: NAFL_PATH,
    body,
    trackingDay: vars.date,
    key: naflKey(vars.date),
  };
}

/** Tahajjud for one night (web `useSetTahajjud`): one queued op per night, the latest replacing the earlier. */
export function tahajjudOp(owner: string, body: TahajjudBody): SalatNewOp<TahajjudBody> {
  assertDay(body.night);
  return {
    ownerUid: owner,
    domain: SALAT_DOMAIN,
    method: 'PUT',
    path: TAHAJJUD_PATH,
    body,
    trackingDay: body.night,
    key: tahajjudKey(body.night),
  };
}

/** A rakat change of a night marked before it was sent keeps that first moment, as the server does. */
export function keepFirstTahajjudAt(next: TahajjudBody) {
  return (earlier: unknown): TahajjudBody => {
    const e = earlier as Partial<TahajjudBody>;
    if (!next.done || !e.done || !e.at) return next;
    return { ...next, at: e.at, ...(e.date ? { date: e.date } : {}) };
  };
}

/** An edit of the same mark made before the first one was sent is not a new moment (web `keepFirstMoment`). */
export function keepFirstPrayedAt(next: PrayerBody) {
  return (earlier: unknown): PrayerBody => {
    const e = earlier as Partial<PrayerBody>;
    if (e.status !== next.status) return next;
    return { ...next, prayedAt: e.prayedAt ?? next.prayedAt };
  };
}

/** Nafl: the same prayers marked again (a new rakat count, say) keep the first moment. */
export function keepFirstCompletedAt(next: NaflBody) {
  const done = (v: Partial<UpdateNaflVars>) =>
    `${v.completed} ${[...(v.types ?? [])].sort().join()}`;
  return (earlier: unknown): NaflBody => {
    const e = earlier as Partial<NaflBody>;
    if (done(e) !== done(next)) return next;
    return { ...next, completedAt: e.completedAt ?? next.completedAt };
  };
}

/** The salat op an outbox row holds; null for a row that is not one (another path in the domain). */
export function salatOpOf(op: Pick<OutboxOp, 'id' | 'path' | 'body'>): SalatOp | null {
  let body: unknown;
  try {
    body = JSON.parse(op.body);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  if (op.path === PRAYER_PATH) return { id: op.id, kind: 'prayer', body: body as PrayerBody };
  if (op.path === NAFL_PATH) return { id: op.id, kind: 'nafl', body: body as NaflBody };
  if (op.path === TAHAJJUD_PATH) return { id: op.id, kind: 'tahajjud', body: body as TahajjudBody };
  return null;
}

/** Leaves out keys whose value is undefined, as the server's answer would. */
function defined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** A prayer as the web's `onMutate` shows it right after the tap. `auto` is gone: any mark is the person's. */
export function prayerEntryAfter(old: PrayerEntry | undefined, v: PrayerBody): PrayerEntry {
  const done = v.status === 'completed' || v.status === 'kaza';
  return defined<PrayerEntry>({
    status: v.status,
    prayedAt: v.status !== 'pending' ? v.prayedAt : undefined,
    location: done ? (v.location ?? 'home') : undefined,
    tasbeeh: done ? (v.tasbeeh ?? false) : false,
    ayatulKursi: done ? (v.ayatulKursi ?? false) : false,
    windowStart: done ? v.windowStart : undefined,
    windowEnd: done ? v.windowEnd : undefined,
    missedReason: v.status === 'missed' ? v.missedReason : undefined,
    // Mirrors the server: omitted keeps the earlier flag.
    qasr: done ? (v.qasr ?? old?.qasr) : undefined,
    jam: done ? (v.jam === undefined ? old?.jam : (v.jam ?? undefined)) : undefined,
  });
}

export function naflEntryAfter(v: NaflBody): NaflEntry {
  return defined<NaflEntry>({
    completed: v.completed,
    types: v.types,
    rakat: v.rakat,
    completedAt: v.completed ? v.completedAt : undefined,
  });
}

/** The day's log as the person should see it: the server's copy with their unsent changes laid over it, oldest
 *  first. Ops of other days are left out. Returns the same object when nothing applies. */
export function applySalatOps(log: SalatLog, ops: readonly SalatOp[]): SalatLog {
  let out = log;
  for (const op of ops) {
    // A night's Tahajjud is not part of the day's log; its `date` is the moment's date, not a row.
    if (op.kind === 'tahajjud' || op.body.date !== log.date) continue;
    if (op.kind === 'prayer') {
      const { prayer } = op.body;
      out = {
        ...out,
        prayers: { ...out.prayers, [prayer]: prayerEntryAfter(out.prayers[prayer], op.body) },
      };
    } else {
      out = { ...out, nafl: naflEntryAfter(op.body) };
    }
  }
  return out;
}

/** What to read again once an op is on the server (web `onSettled`): a prayer moving into or out of `missed`
 *  changes the kaza debt there, so the debt reads follow; a nafl change touches only the day and analytics. */
export function partsToRefresh(op: SalatOp): readonly (readonly unknown[])[] {
  if (op.kind === 'tahajjud') return [['tahajjud'], ['analytics']];
  const day = ['log', op.body.date] as const;
  return op.kind === 'prayer'
    ? [day, ['analytics'], ['debt'], ['debtUnits'], ['debtHistory']]
    : [day, ['analytics']];
}

/** One night as the server answers it (`GET /api/salat/tahajjud?night=`). */
export interface TahajjudState {
  entry: { rakat: number; at?: string; date?: string } | null;
  nights: number;
  currentStreak: number;
  bestStreak: number;
}

/** A night as the person should see it: the server's answer (or nothing yet) with their unsent change to that
 *  night laid over it (web `onMutate`). The streak stays the server's until it reads the night again. */
export function applyTahajjudOps(
  state: TahajjudState | undefined,
  night: string,
  ops: readonly SalatOp[]
): TahajjudState | undefined {
  let out = state;
  for (const op of ops) {
    if (op.kind !== 'tahajjud' || op.body.night !== night) continue;
    const b = op.body;
    out = {
      nights: out?.nights ?? 0,
      currentStreak: out?.currentStreak ?? 0,
      bestStreak: out?.bestStreak ?? 0,
      entry: b.done
        ? {
            ...out?.entry,
            rakat: b.rakat,
            ...(out?.entry?.at ? {} : b.at ? { at: b.at, date: b.date } : {}),
          }
        : null,
    };
  }
  return out;
}

/** The day as the person should see it: the server's copy with their unsent ops laid over it. With no server
 *  copy on the phone (offline after a restart, a day never opened) the ops go over an empty day, so a queued
 *  mark still shows (P4-13: a whole day logged offline, the app killed, then reopened offline). */
export function dayAsShown(
  server: SalatLog | undefined,
  date: string,
  ops: readonly SalatOp[]
): SalatLog | undefined {
  if (server) return applySalatOps(server, ops);
  const mine = ops.some((o) => o.kind !== 'tahajjud' && o.body.date === date);
  return mine ? applySalatOps(emptySalatLog(date), ops) : undefined;
}
