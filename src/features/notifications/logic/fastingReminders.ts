import type { FastingDay } from '@bustandeen/core';

import type { FastingLog } from '@/features/fasting/types';
import { isFastingDay } from '@/features/fasting/logic/quick';
import type { OpenDay } from '@/features/hijri/logic/openDay';
import { addDays } from '@/lib/days';

// When the suhoor and iftar reminders fire (N-11, P7-10). Pure: the caller gives the days' times and rules. Every day
// here is a fast date. Nothing about Rayhanah days is read or known here (rule 7, D40 answer 4).

/** The suhoor lead times offered, in minutes. */
export const SUHOOR_LEADS = [15, 30, 45, 60] as const;
export type SuhoorLead = (typeof SUHOOR_LEADS)[number];
/** How many of them one person can have (owner, 2026-12-30). */
export const MAX_SUHOOR = 3;

/** Without Android's exact-alarm permission a reminder can be an hour late (measured in P7-09), so suhoor's comes at
 *  least this many minutes before the end (D43). */
export const INEXACT_LEAD = 90;

/** How many fast dates are planned ahead; renewed each time the app opens. */
export const HORIZON_DAYS = 14;

export interface ReminderSettings {
  /** Empty: off. */
  suhoor: readonly SuhoorLead[];
  iftar: boolean;
}

/** Core's kinds of day, the two that the end of Ramadan leaves open (hijri `openDay`), and `fastOrEid`: a Ramadan day
 *  that is Eid where the month began a day before Umm al-Qura's (hijri `earlyEid`). */
export type ReminderLevel = FastingDay['level'] | OpenDay | 'fastOrEid';

export interface FastDayFacts {
  /** What kind of day it is for the person's own Hijri settings. */
  level: ReminderLevel;
  /** Null where the sun gives no times. */
  times: { sehri: Date; maghrib: Date } | null;
}

export interface PlannedReminder {
  /** The same day and kind always gives the same id, so planning again never doubles one. */
  id: string;
  kind: 'suhoor' | 'iftar';
  fireAt: Date;
  /** The time its text names: suhoor's end, or Maghrib. */
  at: Date;
  /** The day may be Eid: its text says "if", and asks nobody to fast. */
  onlyIf: 'thirtieth' | 'fastOrEid' | null;
}

/** Minutes before suhoor's end that the reminder is set for. */
export const suhoorLead = (chosen: number, exact: boolean): number =>
  exact ? chosen : Math.max(chosen, INEXACT_LEAD);

const isLeadOn = (lead: number, chosen: readonly number[]) =>
  chosen.includes(lead) || (lead === INEXACT_LEAD && chosen.length > 0);

const onlyIfOf = (level: ReminderLevel): PlannedReminder['onlyIf'] =>
  level === 'thirtieth' || level === 'fastOrEid' ? level : null;
const isRamadan = (level: ReminderLevel) => level === 'ramadan' || onlyIfOf(level) !== null;

/** The minutes before suhoor's end to remind at, the earliest first. Without exact alarms they fall together. */
export const suhoorLeads = (chosen: readonly number[], exact: boolean): number[] =>
  [...new Set(chosen.map((m) => suhoorLead(m, exact)))].sort((a, b) => b - a);

/** Whether a waiting reminder is known to be wrong although the server's fasts could not be read: its kind is off, its
 *  day is ḥarām, or the fast of its day was removed or broken on this phone. */
export function isReminderOff(
  id: string,
  settings: ReminderSettings,
  levelOf: (day: string) => ReminderLevel,
  changed: ReadonlyMap<string, 'removed' | 'broken'>
): boolean {
  const day = id.slice(0, 10);
  // One from before several could be chosen has no number: the plan has set it again under its new name.
  const lead = /-suhoor(\d*)$/.exec(id)?.[1];
  if (lead === undefined ? !settings.iftar : !isLeadOn(Number(lead), settings.suhoor)) return true;
  const level = levelOf(day);
  if (level === 'haram' || level === 'maybeEid' || changed.get(day) === 'broken') return true;
  // A Ramadan day whose log was removed is still a day to fast.
  return !isRamadan(level) && changed.has(day);
}

/** The reminders still to come, from today's fast date on: Ramadan days with the possible 30th, and days with a logged
 *  fast that was not broken. None on a day that may be Eid, even with a fast logged. */
export function planFastingReminders({
  now,
  today,
  settings,
  exact,
  logs,
  factsOf,
}: {
  now: Date;
  today: string;
  settings: ReminderSettings;
  /** Android lets the app set exact alarms (always so on iOS and before Android 12). */
  exact: boolean;
  logs: readonly Pick<FastingLog, 'date' | 'status'>[];
  factsOf: (day: string) => FastDayFacts;
}): PlannedReminder[] {
  if (!settings.suhoor.length && !settings.iftar) return [];
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const out: PlannedReminder[] = [];
  const add = (
    day: string,
    kind: PlannedReminder['kind'],
    at: Date,
    minutesBefore: number,
    onlyIf: PlannedReminder['onlyIf']
  ) => {
    const fireAt = new Date(at.getTime() - minutesBefore * 60_000);
    const id = kind === 'suhoor' ? `${day}-suhoor${minutesBefore}` : `${day}-iftar`;
    if (fireAt > now) out.push({ id, kind, fireAt, at, onlyIf });
  };
  for (let i = 0; i < HORIZON_DAYS; i += 1) {
    const day = addDays(today, i);
    const { level, times } = factsOf(day);
    if (!times || level === 'maybeEid') continue;
    const onlyIf = onlyIfOf(level);
    const kind = level === 'thirtieth' || level === 'fastOrEid' ? 'ramadan' : level;
    if (!isFastingDay(byDate.get(day), kind, false)) continue;
    for (const m of suhoorLeads(settings.suhoor, exact)) add(day, 'suhoor', times.sehri, m, onlyIf);
    if (settings.iftar) add(day, 'iftar', times.maghrib, 0, onlyIf);
  }
  return out;
}
