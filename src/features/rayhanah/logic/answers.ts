import type { CycleLog, EndMark, EpisodeType, School, StartMark } from '../types';
import { daysFrom } from './record';
import type { PastBody } from './writes';

// What has to be answered before a first or last day can be saved (web `CycleMomentQuestions.tsx`, `cyclePastAnswers.ts`).
// The answers are only passed on: the server reads them and decides which prayers are excused (web issue 431).

export function startAnswered(school: School, mark: StartMark | null): boolean {
  if (!mark) return false;
  if (mark.slot === 'morning' || mark.prayed === true) return true;
  if (mark.prayed !== false) return false;
  // Not yet prayed: the Ḥanafī question ends here, the majority are also asked about the time that had passed.
  return school === 'hanafi' || typeof mark.enough === 'boolean';
}

export const endAnswered = (mark: EndMark | null): boolean =>
  !!mark && (mark.slot === 'morning' || typeof mark.enough === 'boolean');

/** She does not remember when on that day it was: no answer is sent, and the server excuses the whole day. */
export const FORGOTTEN = 'forgotten';
export type PastAnswer<M> = M | typeof FORGOTTEN | null;

export interface PastPeriod {
  type: EpisodeType;
  startDate: string | null;
  endDate: string | null;
  start: PastAnswer<StartMark>;
  end: PastAnswer<EndMark>;
}

/** The server refuses a longer one, so that a mistyped month cannot excuse a season of prayers. */
export const MAX_SPAN = 60;

/** Why these dates cannot be saved, as the server would say: null when they can. `except`: the period being corrected. */
export function spanProblem(
  logs: readonly CycleLog[],
  start: string,
  end: string | null,
  today: string,
  except?: CycleLog
): 'order' | 'long' | 'overlap' | null {
  if (end !== null && end < start) return 'order';
  if (end !== null && daysFrom(start, end) + 1 > MAX_SPAN) return 'long';
  // One still going on covers every day since.
  const last = end ?? today;
  const clash = logs.some(
    (l) => l.startDate !== except?.startDate && l.startDate <= last && (l.endDate ?? today) >= start
  );
  return clash ? 'overlap' : null;
}

const isMark = <M extends object>(a: PastAnswer<M>): a is M => a !== null && a !== FORGOTTEN;

/** What is sent, or null while something is still to be answered. It ended before today, as the server demands: one that
 *  ends today is logged with "My period started". `chosen`: her school, only when she was asked for it. */
export function pastBody(
  p: PastPeriod,
  school: School,
  today: string,
  chosen: School | null
): PastBody | null {
  const { startDate, endDate, start, end } = p;
  if (!startDate || !endDate || endDate < startDate || endDate >= today) return null;
  if (daysFrom(startDate, endDate) + 1 > MAX_SPAN) return null;
  if (start !== FORGOTTEN && !startAnswered(school, start)) return null;
  if (end !== FORGOTTEN && !endAnswered(end)) return null;
  return {
    startDate,
    endDate,
    type: p.type,
    today,
    ...(isMark(start) ? { startMark: start } : {}),
    ...(isMark(end) ? { endMark: end } : {}),
    ...(chosen ? { madhab: chosen } : {}),
  };
}
