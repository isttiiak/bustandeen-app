import type { HaramFastId } from '@bustandeen/core';

import { addDays, noonOf } from '@/lib/days';

import type { ReminderLevel } from './fastingReminders';
import { AFTER_MAGHRIB_MIN } from './monthReminder';

// Reminders for the days people look out for (owner, 2026-12-29): the evening before a Monday or Thursday fast, the odd
// nights of the last ten, and Eid. Pure: the caller gives the days and their times. Nothing about Rayhanah days is read or
// known here (rule 7). A night belongs to the day after it, so its reminder comes on the evening before that date.

export interface DayReminderSettings {
  monThu: boolean;
  oddNights: boolean;
  eid: boolean;
}

/** How many dates are planned ahead; renewed each time the app opens. */
export const DAYS_AHEAD = 14;
/** The morning of Eid: a little after Fajr, so it does not come together with the prayer's own reminder. */
export const AFTER_FAJR_MIN = 20;

export interface DayFacts {
  level: ReminderLevel;
  /** Core suggests the Monday or Thursday fast, and nothing speaks against fasting that day. */
  monThu: boolean;
  /** The number of an odd night of the last ten that belongs to this date, or null. */
  oddNight: number | null;
  haram: HaramFastId | null;
  /** The month was announced, or the person said when it began: its Eid is not only a calculated date. */
  announced: boolean;
  times: { fajr: Date; maghrib: Date } | null;
}

export type PlannedDayReminder = {
  /** The same day and kind always gives the same id, so planning again never doubles one. */
  id: string;
  fireAt: Date;
  /** The date it is about. */
  day: string;
} & (
  | { kind: 'monday' | 'thursday' | 'maybeEid' }
  | { kind: 'oddNight'; night: number }
  | { kind: 'eidTomorrow' | 'eidToday'; eid: 'eid_fitr' | 'eid_adha' }
);

const eidOf = (id: HaramFastId | null) => (id === 'eid_fitr' || id === 'eid_adha' ? id : null);

export function planDayReminders({
  now,
  today,
  settings,
  factsOf,
}: {
  now: Date;
  /** Core `fastDate`. */
  today: string;
  settings: DayReminderSettings;
  factsOf: (day: string) => DayFacts;
}): PlannedDayReminder[] {
  if (!settings.monThu && !settings.oddNights && !settings.eid) return [];
  const out: PlannedDayReminder[] = [];
  const add = (r: PlannedDayReminder) => {
    if (r.fireAt > now) out.push(r);
  };
  const later = (at: Date, minutes: number) => new Date(at.getTime() + minutes * 60_000);
  let before = factsOf(today);
  for (let i = 0; i <= DAYS_AHEAD; i += 1) {
    const day = addDays(today, i);
    const facts = i === 0 ? before : factsOf(day);
    // The evening before; today's own has passed.
    const evening = i > 0 && before.times ? later(before.times.maghrib, AFTER_MAGHRIB_MIN) : null;
    const eid = facts.level === 'haram' ? eidOf(facts.haram) : null;
    if (evening) {
      if (settings.monThu && facts.monThu && facts.level === 'normal') {
        const kind = noonOf(day).getDay() === 1 ? 'monday' : 'thursday';
        add({ id: `${day}-fast`, kind, day, fireAt: evening });
      }
      if (settings.oddNights && facts.oddNight !== null)
        add({
          id: `${day}-night`,
          kind: 'oddNight',
          night: facts.oddNight,
          day,
          fireAt: evening,
        });
      // Al-Fitr waits for the moon of that evening; al-Adha for a month nobody has announced yet. Both are said as a
      // question, never as Eid.
      if (settings.eid && (facts.level === 'thirtieth' || (eid && !facts.announced)))
        add({ id: `${day}-eve`, kind: 'maybeEid', day, fireAt: evening });
      if (settings.eid && eid && facts.announced)
        add({ id: `${day}-eve`, kind: 'eidTomorrow', eid, day, fireAt: evening });
    }
    if (settings.eid && eid && facts.announced && facts.times)
      add({
        id: `${day}-eid`,
        kind: 'eidToday',
        eid,
        day,
        fireAt: later(facts.times.fajr, AFTER_FAJR_MIN),
      });
    before = facts;
  }
  return out;
}
