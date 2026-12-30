import type { RamadanWindow } from '@bustandeen/core';

import { addDays } from '@/lib/days';

import type { FastingLog, FastingSummary } from '../types';
import type { FastsToMakeUp } from './fastsToMakeUp';
import { historyAsShown, type FastingOp } from './writes';

// What the Fasting page works out from its reads (web `pages/FastingTracker.tsx`). Pure: the screen passes the time.

export type LogsByDate = Readonly<Record<string, FastingLog | undefined>>;

/** Every fast the page knows, by date: the summary's recent logs, then the history once it is read, then the unsent
 *  taps over both. Used for the strip and calendar dots and the days beside the one being logged. */
export function logsByDate(
  recent: readonly FastingLog[] | undefined,
  history: readonly FastingLog[] | undefined,
  ops: readonly FastingOp[],
  today: string
): LogsByDate {
  const server = new Map<string, FastingLog>();
  for (const l of [...(recent ?? []), ...(history ?? [])]) server.set(l.date, l);
  const shown = historyAsShown([...server.values()], ops, addDays(today, -400), addDays(today, 1));
  return Object.fromEntries((shown ?? []).map((l) => [l.date, l]));
}

export type Debt =
  | {
      id: string;
      category: 'qada' | 'kaffarah';
      done: number;
      target: number;
      /** The numbers are not all here yet: none is shown. */
      unknown?: boolean;
    }
  | {
      id: string;
      category: 'nadhr';
      vowId: string;
      title: string;
      done: number;
      target: number;
      unknown?: undefined;
    };

/** What the person owes: the fasts to make up, their vows, then a running kaffarah (owner, 2026-12-30). */
export function debtsOf(
  s: FastingSummary | undefined,
  fasts: Pick<FastsToMakeUp, 'owed' | 'left'> & { known: boolean }
): Debt[] {
  if (!s) return [];
  const { kaffarah, vows } = s.profile;
  return [
    ...(fasts.owed > 0
      ? [
          {
            id: 'qada',
            category: 'qada' as const,
            done: fasts.owed - fasts.left,
            target: fasts.owed,
            unknown: !fasts.known,
          },
        ]
      : []),
    ...vows.map((v) => ({
      id: `vow-${v.id}`,
      category: 'nadhr' as const,
      vowId: v.id,
      title: v.title,
      done: v.completed,
      target: v.targetDays,
    })),
    ...(kaffarah.active
      ? [
          {
            id: 'kaffarah',
            category: 'kaffarah' as const,
            done: s.kaffarah.currentRun,
            target: kaffarah.targetDays,
          },
        ]
      : []),
  ];
}

/** The arch's capsules: a vow leaves once it is kept (web `debtCapsules`). */
export const openDebts = (debts: readonly Debt[]): Debt[] =>
  debts.filter((d) => d.category !== 'nadhr' || d.done < d.target);

/** Days until Ramadan when the make-up notice shows: qada left, Ramadan not begun and at most 30 days away. */
export function qadaNoticeDays(w: RamadanWindow | null, remaining: number): number | null {
  if (!w || remaining <= 0 || w.active || w.daysUntil <= 0 || w.daysUntil > 30) return null;
  return w.daysUntil;
}

/** Today's intention is counted once Maghrib has passed. Past days are the server's to count; without a saved place
 *  there is no Maghrib, so the person says so themselves. */
export function intentionKept(
  log: FastingLog | null | undefined,
  today: string,
  maghrib: Date | null,
  now: Date
): boolean {
  return !!log && log.status === 'intended' && log.date === today && !!maghrib && now > maghrib;
}

/** Whether "I completed it!" is offered: an intention whose Maghrib has passed, or is not known. */
export function canComplete(
  log: FastingLog,
  today: string,
  maghrib: Date | null,
  now: Date
): boolean {
  if (log.status !== 'intended' || log.date > today) return false;
  return log.date !== today || !maghrib || now >= maghrib;
}

/** The two kaffarahs of fasting: 60 for a Ramadan fast, 3 for a broken oath. The person says which, never the app. The
 *  schools differ on whether the three must follow each other, so the app does not say that they must. */
export const RAMADAN_DAYS = 60;
export const OATH_DAYS = 3;

export const MAX_QADA = 10_000;

/** The owed days as typed (Bangla digits too), or null when it is not a whole number the server takes. */
export function parseOwed(raw: string): number | null {
  const s = raw.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n <= MAX_QADA ? n : null;
}
