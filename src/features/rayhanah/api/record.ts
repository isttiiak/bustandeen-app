import { api } from '@/lib/api';

import {
  MOMENT_SLOTS,
  type CycleLog,
  type CycleRecord,
  type EndMark,
  type MomentSlot,
  type StartMark,
} from '../types';

// Her record in the answer of `GET /api/cycle/summary`, read leniently, and the changes that need a connection.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const readDay = (v: unknown): string | null => (typeof v === 'string' && DAY.test(v) ? v : null);
const readBool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const readSlot = (v: unknown): MomentSlot | null =>
  (MOMENT_SLOTS as readonly unknown[]).includes(v) ? (v as MomentSlot) : null;
const readCount = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;

export function readStartMark(v: unknown): StartMark | null {
  const m = (v ?? {}) as Record<string, unknown>;
  const slot = readSlot(m.slot);
  return slot && { slot, prayed: readBool(m.prayed), enough: readBool(m.enough) };
}

export function readEndMark(v: unknown): EndMark | null {
  const m = (v ?? {}) as Record<string, unknown>;
  const slot = readSlot(m.slot);
  return slot && { slot, enough: readBool(m.enough) };
}

function readLog(v: unknown): CycleLog[] {
  const l = (v ?? {}) as Record<string, unknown>;
  const startDate = readDay(l.startDate);
  // An end that cannot be read is not "still going on": such a row is left out.
  if (!startDate || typeof l._id !== 'string' || (l.endDate !== null && !readDay(l.endDate)))
    return [];
  return [
    {
      id: l._id,
      type: l.type === 'nifas' ? 'nifas' : 'hayd',
      startDate,
      endDate: readDay(l.endDate),
      startMark: readStartMark(l.startMark),
      endMark: readEndMark(l.endMark),
      lastExcusedDay: readDay(l.lastExcusedDay),
      waiting: false,
    },
  ];
}

export function readRecord(res: unknown): CycleRecord {
  const r = (res ?? {}) as Record<string, unknown>;
  const a = r.active as Record<string, unknown> | null | undefined;
  const start = readDay(a?.startDate);
  const expecting = r.pregnancy as Record<string, unknown> | null | undefined;
  const prediction = (r.prediction ?? {}) as Record<string, unknown>;
  const nextStart = readDay(prediction.nextStart);
  const dayCount = readCount(a?.dayCount, 1);
  const maxDays = readCount(a?.maxDays, 15);
  return {
    active:
      a && start
        ? {
            type: a.type === 'nifas' ? 'nifas' : 'hayd',
            startDate: start,
            dayCount,
            maxDays,
            beyondMax: dayCount > maxDays,
            lastExcusedDay: readDay(a.lastExcusedDay),
            stillGoingOn: readDay(a.stillGoingOn),
            waiting: false,
          }
        : null,
    school: r.madhab === 'hanafi' ? 'hanafi' : 'majority',
    // Anything but the server's clear "she chose" is not a choice: she is asked.
    schoolChosen: r.madhabChosen === true,
    pregnancy: expecting?.active === true ? { dueDate: readDay(expecting.dueDate) } : null,
    prediction:
      nextStart === null
        ? null
        : {
            nextStart,
            cycleDays: readCount(prediction.avgCycleDays, 28),
            basedOn: readCount(prediction.basedOnCycles, 0),
          },
    avgPeriodDays: readCount(prediction.avgPeriodDays, 7),
    logs: (Array.isArray(r.logs) ? r.logs : [])
      .flatMap(readLog)
      .sort((x, y) => (x.startDate < y.startDate ? 1 : -1)),
  };
}

/** What a correction may change; `endDate: null` reopens the period, `lastExcusedDay: null` takes her choice back. */
export interface LogEdit {
  startDate?: string;
  endDate?: string | null;
  startMark?: StartMark;
  endMark?: EndMark;
  lastExcusedDay?: string | null;
  stillGoingOn?: string;
}

export const editLog = (uid: string, id: string, edit: LogEdit): Promise<unknown> =>
  api.request(`/cycle/logs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: edit,
    asUid: uid,
  });

export const deleteLog = (uid: string, id: string): Promise<unknown> =>
  api.request(`/cycle/logs/${encodeURIComponent(id)}`, { method: 'DELETE', asUid: uid });

/** Turns pregnancy mode on, which needs the expected date, or off. It changes no prayer and no fast. */
export const setPregnancy = (uid: string, dueDate: string | null): Promise<unknown> =>
  api.request('/cycle/pregnancy', {
    method: 'PATCH',
    body: dueDate ? { active: true, dueDate } : { active: false },
    asUid: uid,
  });
