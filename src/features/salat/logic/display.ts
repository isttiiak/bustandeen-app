import type { PrayerEntry, PrayerLocation, PrayerStatus } from '../types';
import { normaliseStatus } from './status';

// What one prayer row shows, from the server's entry and where the day stands (the website's SalatTracker and
// SalatPrayerRow, v5.203.1, WEB-04). Pure, so the prototype (P4-05) and the real screen (P4-06) read the same rules:
// - an automatic Miss (the server's sweep, `auto: true`) says so and is changeable in one tap;
// - an unlogged prayer is never Kaza;
// - with "Count kaza debt" off, a past unmarked prayer is neutral "Not logged", not a Miss.

/** Where a prayer of today stands against the clock. Past days have no timing. */
export type PrayerTiming = 'future' | 'current' | 'overdue' | 'earlier';

export interface RowContext {
  /** The selected date is the open prayer date. */
  isToday: boolean;
  /** Before the open day and not a date the app asks to confirm: its unmarked prayers can be owed. */
  isPastDay: boolean;
  /** "Count kaza debt" (absent from an older server: on). */
  counting: boolean;
  /** A new person's first day: this prayer had begun before they started, so it is not counted. */
  firstDayOpen?: boolean;
  /** The server's answer for this day is from after the day was over. It counts on every read, so what it still calls
   *  pending is not owed (web v5.248.2). */
  settled?: boolean;
  /** The person's change has not reached the server, which may make the prayer owed again. */
  waiting?: boolean;
  /** Today only. */
  timing?: PrayerTiming;
  /** Excused by Rayhanah days (display only; rule 7). */
  excused?: boolean;
  /** Joined early (jam' taqdim) lets a future prayer be logged; kept as the server sends it. */
  joinedEarly?: boolean;
}

export type RowKind =
  /** Rayhanah days: nothing to log. */
  | 'excused'
  /** Today, its time has not come: no buttons. */
  | 'locked'
  | 'done'
  | 'kaza'
  /** The person's own Miss. */
  | 'miss'
  /** Missed by the server's sweep: "Not logged, counted as owed". */
  | 'autoMiss'
  /** Past and unmarked with counting on: the server will count it (its sweep has not run yet). */
  | 'owedUnlogged'
  /** Past and unmarked, and the server has not counted it: neutral, and it says so. */
  | 'notCounted'
  /** Past and unmarked, nothing counted, or not known yet: neutral. */
  | 'notLogged'
  /** Today, its time has come, unmarked. */
  | 'open';

export function rowKind(entry: PrayerEntry | undefined, ctx: RowContext): RowKind {
  if (ctx.excused) return 'excused';
  const status = normaliseStatus(entry?.status);
  if (ctx.isToday && ctx.timing === 'future' && !ctx.joinedEarly && status === 'pending') {
    return 'locked';
  }
  if (status === 'completed') return 'done';
  if (status === 'kaza') return 'kaza';
  if (status === 'missed') return entry?.auto === true ? 'autoMiss' : 'miss';
  if (ctx.isToday) return 'open';
  if (ctx.waiting) return 'notLogged';
  if (ctx.isPastDay && ctx.counting) {
    if (ctx.settled) return 'notCounted';
    if (!ctx.firstDayOpen) return 'owedUnlogged';
  }
  return 'notLogged';
}

/** What the prayer's card shows (web `SalatPrayerRow`): today, before its time, nothing can be changed, whatever it was
 *  saved as (a mark can be ahead of its time after the place or the calculation changed). The arch keeps its leaf. */
export function cardKind(
  kind: RowKind,
  timing: PrayerTiming | undefined,
  joinedEarly: boolean
): RowKind {
  return timing === 'future' && !joinedEarly && kind !== 'excused' ? 'locked' : kind;
}

/** A Done that "Auto-mark prayers" set, not the person (web `autoDone`): it says so until they mark it themselves. */
export function isAutoDone(entry: PrayerEntry | undefined, kind: RowKind): boolean {
  return kind === 'done' && entry?.auto === true;
}

/** Where a prayer was prayed (web `SalatPrayerDetails` `place`): an automatic mark without a place claims none; the
 *  person's own reads as home. */
export function shownPlace(entry: PrayerEntry | undefined): PrayerLocation | undefined {
  return entry?.location ?? (entry?.auto ? undefined : 'home');
}

/** The Done / Kaza / Miss button shown pressed for a row, if any. Never Kaza for an unlogged prayer. */
export function pressedStatus(kind: RowKind): Exclude<PrayerStatus, 'pending'> | null {
  if (kind === 'done') return 'completed';
  if (kind === 'kaza') return 'kaza';
  if (kind === 'miss' || kind === 'autoMiss') return 'missed';
  return null;
}

/** True for the rows that read as owed (tinted as a Miss). */
export function readsOwed(kind: RowKind): boolean {
  return kind === 'miss' || kind === 'autoMiss' || kind === 'owedUnlogged';
}

/** An open prayer of today whose window has closed: a gentle nudge, never a Miss. */
export function isOverdue(kind: RowKind, timing: PrayerTiming | undefined): boolean {
  return kind === 'open' && timing === 'overdue';
}

/**
 * The status a tap on Done / Kaza / Miss saves (web `handleStatus`): tapping the pressed one clears it, except an
 * automatic Miss, where tapping Miss makes it the person's own. Any tap of the person's clears `auto`.
 */
export function tapResult(
  entry: PrayerEntry | undefined,
  tapped: Exclude<PrayerStatus, 'pending'>
): PrayerEntry {
  const current = normaliseStatus(entry?.status);
  const status: PrayerStatus = current === tapped && entry?.auto !== true ? 'pending' : tapped;
  const next: PrayerEntry = { ...entry, status };
  delete next.auto;
  if (status !== 'missed') delete next.missedReason;
  if (status !== 'completed') delete next.location;
  return next;
}

/** Prayers that count as prayed in the hero: Done, Kaza and excused (as the website counts them). */
export function countsAsPrayed(kind: RowKind): boolean {
  return kind === 'done' || kind === 'kaza' || kind === 'excused';
}

/** Details open under a row: where it was prayed (Done, Kaza) or why it was missed (a Miss). */
export function hasDetails(kind: RowKind): boolean {
  return kind === 'done' || kind === 'kaza' || kind === 'miss' || kind === 'autoMiss';
}
