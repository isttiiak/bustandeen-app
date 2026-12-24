import type { FastingLog } from '@/features/fasting/types';
import { isFastingDay } from '@/features/fasting/logic/quick';
import { addDays } from '@/lib/days';

// When the suhoor and iftar reminders fire (N-11, P7-10). Pure: the caller gives the days' times and rules. Every day
// here is a fast date. Nothing about Rayhanah days is read or known here (rule 7, D40 answer 4).

/** The suhoor lead times offered, in minutes; 0 is off. */
export const SUHOOR_LEADS = [0, 15, 30, 45, 60] as const;
export type SuhoorLead = (typeof SUHOOR_LEADS)[number];

/** Without Android's exact-alarm permission a reminder can be an hour late (measured in P7-09), so suhoor's comes at
 *  least this many minutes before the end (D43). */
export const INEXACT_LEAD = 90;

/** How many fast dates are planned ahead; renewed each time the app opens. */
export const HORIZON_DAYS = 14;

export interface ReminderSettings {
  suhoor: SuhoorLead;
  iftar: boolean;
}

export interface FastDayFacts {
  /** The person's own Hijri settings make it a Ramadan day. */
  ramadan: boolean;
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
}

/** Minutes before suhoor's end that the reminder is set for. */
export const suhoorLead = (chosen: number, exact: boolean): number =>
  exact ? chosen : Math.max(chosen, INEXACT_LEAD);

/** The reminders still to come, from today's fast date on: Ramadan days, and days with a logged fast that was not
 *  broken. */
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
  if (!settings.suhoor && !settings.iftar) return [];
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const out: PlannedReminder[] = [];
  const add = (day: string, kind: PlannedReminder['kind'], at: Date, minutesBefore: number) => {
    const fireAt = new Date(at.getTime() - minutesBefore * 60_000);
    if (fireAt > now) out.push({ id: `${day}-${kind}`, kind, fireAt, at });
  };
  for (let i = 0; i < HORIZON_DAYS; i += 1) {
    const day = addDays(today, i);
    const { ramadan, times } = factsOf(day);
    if (!times || !isFastingDay(byDate.get(day), ramadan, false)) continue;
    if (settings.suhoor) add(day, 'suhoor', times.sehri, suhoorLead(settings.suhoor, exact));
    if (settings.iftar) add(day, 'iftar', times.maghrib, 0);
  }
  return out;
}
