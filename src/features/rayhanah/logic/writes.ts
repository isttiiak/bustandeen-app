import { addDays } from '@/lib/days';
import { PRAYER_IDS } from '@/features/salat/types';
import type { NewOp, OutboxOp } from '@/sync/outbox/repo';

import type { HerDays } from '../api/excused';
import { readEndMark, readStartMark } from '../api/record';
import type {
  CycleActive,
  CycleLog,
  CycleRecord,
  EndMark,
  EpisodeType,
  School,
  StartMark,
} from '../types';
import { daysFrom, excusedUntil, maxDaysOf } from './record';

// Her changes that can wait for a connection (P8-03), and her record with them laid over the server's copy. Only what she
// wrote is laid over it: which prayers a new period excuses is the server's answer and is not worked out here.

export const CYCLE_DOMAIN = 'cycle';
export const START_PATH = '/cycle/start';
export const END_PATH = '/cycle/end';
export const PAST_PATH = '/cycle/logs';
export const SCHOOL_PATH = '/cycle/profile';

export interface StartBody {
  date: string;
  type: EpisodeType;
  startMark?: StartMark;
  /** Only when she was asked for her school with this period. */
  madhab?: School;
}
export interface EndBody {
  date: string;
  endMark?: EndMark;
}
/** For "I don't remember" that day's mark is left out: the server refuses null. */
export interface PastBody {
  startDate: string;
  endDate: string;
  type: EpisodeType;
  /** The prayer date she added it on, kept although it is sent later. */
  today: string;
  startMark?: StartMark;
  endMark?: EndMark;
  madhab?: School;
}

export type CycleOp =
  | { id: string; kind: 'start'; body: StartBody }
  | { id: string; kind: 'end'; body: EndBody }
  | { id: string; kind: 'past'; body: PastBody }
  | { id: string; kind: 'school'; body: { madhab: School } };

type Keyed = NewOp & { key: string };
const op = (
  ownerUid: string,
  path: string,
  key: string,
  body: object,
  trackingDay?: string
): Keyed => ({
  ownerUid,
  domain: CYCLE_DOMAIN,
  method: path === SCHOOL_PATH ? 'PATCH' : 'POST',
  path,
  body,
  key,
  ...(trackingDay ? { trackingDay } : {}),
});

export const startOp = (uid: string, body: StartBody) =>
  op(uid, START_PATH, `start:${body.date}`, body, body.date);
export const endOp = (uid: string, body: EndBody) =>
  op(uid, END_PATH, `end:${body.date}`, body, body.date);
export const pastOp = (uid: string, body: PastBody) =>
  op(uid, PAST_PATH, `past:${body.startDate}:${body.endDate}`, body, body.today);
export const schoolOp = (uid: string, madhab: School) => op(uid, SCHOOL_PATH, 'school', { madhab });

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const schoolOf = (v: unknown): School | undefined =>
  v === 'hanafi' || v === 'majority' ? v : undefined;

/** A queued write read back from the table; null for one this version does not know. */
export function cycleOpOf(row: Pick<OutboxOp, 'id' | 'path' | 'body'>): CycleOp | null {
  let b: Record<string, unknown>;
  try {
    b = (JSON.parse(row.body) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  const type: EpisodeType = b.type === 'nifas' ? 'nifas' : 'hayd';
  const startMark = readStartMark(b.startMark) ?? undefined;
  const endMark = readEndMark(b.endMark) ?? undefined;
  const madhab = schoolOf(b.madhab);
  const { id } = row;
  if (row.path === START_PATH && isDay(b.date))
    return { id, kind: 'start', body: { date: b.date, type, startMark, madhab } };
  if (row.path === END_PATH && isDay(b.date))
    return { id, kind: 'end', body: { date: b.date, endMark } };
  if (row.path === PAST_PATH && isDay(b.startDate) && isDay(b.endDate) && isDay(b.today))
    return {
      id,
      kind: 'past',
      body: {
        startDate: b.startDate,
        endDate: b.endDate,
        today: b.today,
        type,
        startMark,
        endMark,
        madhab,
      },
    };
  if (row.path === SCHOOL_PATH && madhab) return { id, kind: 'school', body: { madhab } };
  return null;
}

/** Whether a period started on this phone still waits to be sent, with no end after it. */
export const startWaits = (ops: readonly CycleOp[]): boolean =>
  ops.findLast((o) => o.kind === 'start' || o.kind === 'end')?.kind === 'start';
export const endWaits = (ops: readonly CycleOp[]): boolean =>
  ops.findLast((o) => o.kind === 'start' || o.kind === 'end')?.kind === 'end';

/** What the outbox does with a refused change of hers (it is emptied at once, doc 05), and which waiting ones go with it:
 *  the end she wrote belongs to the start that was refused. Sent alone it could end another period, one this phone did not
 *  know of. Null for the writes of other features. */
export function dropsWithRefused(
  op: OutboxOp,
  waiting: readonly OutboxOp[]
): readonly string[] | null {
  if (op.domain !== CYCLE_DOMAIN) return null;
  if (op.path !== START_PATH) return [];
  const next = waiting.find((o) => o.path === START_PATH || o.path === END_PATH);
  return next?.path === END_PATH ? [next.id] : [];
}

/** The same past period already waits (a second tap). */
export const pastWaits = (ops: readonly CycleOp[], body: PastBody): boolean =>
  ops.some(
    (o) =>
      o.kind === 'past' && o.body.startDate === body.startDate && o.body.endDate === body.endDate
  );

const newLog = (over: Partial<CycleLog> & Pick<CycleLog, 'type' | 'startDate'>): CycleLog => ({
  id: null,
  endDate: null,
  startMark: null,
  endMark: null,
  lastExcusedDay: null,
  waiting: true,
  ...over,
});

const newestFirst = (logs: CycleLog[]): CycleLog[] =>
  [...logs].sort((x, y) => (x.startDate < y.startDate ? 1 : -1));

/** One change laid over the logs. Laying it over a copy that already has it changes nothing: an answer from the server may
 *  hold a change whose own answer was lost. */
function logsWith(logs: CycleLog[], o: CycleOp): CycleLog[] {
  switch (o.kind) {
    case 'start':
      // One period at a time: with one open the server refuses the second.
      if (logs.some((l) => l.endDate === null || l.startDate === o.body.date)) return logs;
      return newestFirst([
        ...logs,
        newLog({
          type: o.body.type,
          startDate: o.body.date,
          startMark: o.body.startMark ?? null,
        }),
      ]);
    case 'end':
      return logs.map((l) => {
        if (l.endDate !== null || o.body.date < l.startDate) return l;
        // Her last excused day says nothing once it lies outside the period (server `dropSpentChoice`).
        const spent = l.lastExcusedDay !== null && l.lastExcusedDay > o.body.date;
        return {
          ...l,
          endDate: o.body.date,
          endMark: o.body.endMark ?? null,
          lastExcusedDay: spent ? null : l.lastExcusedDay,
          waiting: true,
        };
      });
    case 'past':
      if (logs.some((l) => l.startDate === o.body.startDate)) return logs;
      return newestFirst([
        ...logs,
        newLog({
          type: o.body.type,
          startDate: o.body.startDate,
          endDate: o.body.endDate,
          startMark: o.body.startMark ?? null,
          endMark: o.body.endMark ?? null,
        }),
      ]);
    case 'school':
      return logs;
  }
}

/** Her record on `today` with her waiting changes. The days are counted again: the copy may be from an earlier day. */
export function recordAsShown(
  record: CycleRecord,
  ops: readonly CycleOp[],
  today: string
): CycleRecord {
  const logs = ops.reduce(logsWith, record.logs);
  const chosen = ops.findLast((o) => 'madhab' in o.body && o.body.madhab !== undefined);
  const school = (chosen && 'madhab' in chosen.body && chosen.body.madhab) || record.school;
  const open = logs.find((l) => l.endDate === null && l.startDate <= today);
  let active: CycleActive | null = null;
  if (open) {
    const same = record.active?.startDate === open.startDate ? record.active : null;
    const dayCount = daysFrom(open.startDate, today) + 1;
    const maxDays = maxDaysOf(open.type, school);
    active = {
      type: open.type,
      startDate: open.startDate,
      dayCount,
      maxDays,
      beyondMax: dayCount > maxDays,
      lastExcusedDay: open.lastExcusedDay,
      stillGoingOn: same?.stillGoingOn ?? null,
      waiting: open.waiting,
    };
  }
  // The estimate rests on her periods: with one of them changed here, the server has to work it out again.
  const prediction = ops.some((o) => o.kind !== 'school') ? null : record.prediction;
  return {
    ...record,
    logs,
    active,
    prediction,
    school,
    schoolChosen: record.schoolChosen || !!chosen,
  };
}

type FastSpan = { from: string; to: string | null };

/** A period that began after Maghrib did not take that day's fast: it had ended by then (server `getFastEpisodes`). */
export const beganLate = (mark?: StartMark | null): boolean =>
  mark?.slot === 'maghrib' || mark?.slot === 'isha';
const fastFrom = (start: string, mark?: StartMark | null): string =>
  beganLate(mark) ? addDays(start, 1) : start;

/** The days her periods took the fast, with her waiting changes, so that the list of fasts to make up follows at once. */
export function fastEpisodesAsShown(
  spans: readonly FastSpan[],
  ops: readonly CycleOp[]
): FastSpan[] {
  let out = [...spans];
  const add = (from: string, to: string | null) => {
    if ((to !== null && to < from) || out.some((s) => s.from === from)) return;
    out = [...out, { from, to }].sort((x, y) => (x.from < y.from ? -1 : 1));
  };
  for (const o of ops) {
    if (o.kind === 'start' && !out.some((s) => s.to === null))
      add(fastFrom(o.body.date, o.body.startMark), null);
    if (o.kind === 'past') add(fastFrom(o.body.startDate, o.body.startMark), o.body.endDate);
    if (o.kind === 'end') {
      const { date } = o.body;
      // The running one: open, or up to her last excused day when she ends it before that.
      out = out.flatMap((s) => {
        if (s.to !== null && (s.from > date || s.to <= date)) return [s];
        return s.from <= date ? [{ ...s, to: date }] : [];
      });
    }
  }
  return out;
}

/** Her days for the other screens, with her waiting changes (P8-08). */
export interface ShownDays extends HerDays {
  /** Days a waiting change starts or ends on with a prayer named: which prayers they excuse is the server's answer. Until it
   *  comes they are ordinary days to log, and nothing on them is called missed. */
  unsettled: readonly string[];
}

/**
 * Which days a waiting change excuses, without working out any prayer: a day wholly inside a period is excused, and so is
 * its first or last day when she named no prayer (the server says the same, `excusedPrayersOn`). `today` may be later than
 * the day of the copy: a period still going on then covers the days since.
 */
export function excuseAsShown(data: HerDays, ops: readonly CycleOp[], today: string): ShownDays {
  if (ops.length === 0 && data.day >= today) return { ...data, unsettled: [] };
  const known = new Set(data.record.logs.map((l) => l.startDate));
  const { logs, active } = recordAsShown(data.record, ops, today);
  const days = new Map((data.excusedDays ?? data.partialDays).map((d) => [d.date, d.excused]));
  const unsettled = new Set<string>();
  for (const log of logs) {
    const running = log.endDate === null && active?.startDate === log.startDate;
    if (!log.waiting && !running) continue;
    const until = excusedUntil(log) ?? today;
    // The copy was read while it still ran.
    for (const day of [...days.keys()]) if (day >= log.startDate && day > until) days.delete(day);
    for (let day = log.startDate; day <= until && day <= today; day = addDays(day, 1)) {
      const asks =
        (day === log.startDate && log.startMark !== null && !known.has(day)) ||
        (day === log.endDate && log.endMark !== null);
      if (asks) {
        days.delete(day);
        unsettled.add(day);
      } else if (!known.has(day) && !days.has(day)) days.set(day, [...PRAYER_IDS]);
    }
  }
  const listed = [...days]
    .map(([date, excused]) => ({ date, excused }))
    .sort((x, y) => (x.date < y.date ? -1 : 1));
  return {
    ...data,
    active: active !== null,
    activeStart: active?.startDate ?? null,
    lastExcusedDay: active?.lastExcusedDay ?? null,
    asksLastDay: !!active && active.beyondMax && active.lastExcusedDay === null,
    excusedDays: data.excusedDays && listed,
    partialDays: listed.filter((d) => d.excused.length < PRAYER_IDS.length),
    fastEpisodes: data.fastEpisodes && fastEpisodesAsShown(data.fastEpisodes, ops),
    unsettled: [...unsettled],
  };
}
