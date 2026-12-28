import { addDays, noonOf } from '@/lib/days';

// When the reminders of the five prayers fire (N-01, without adhan). Pure: the caller gives the days' times. Every day
// here is a prayer date. Nothing about Rayhanah days, the Salat record or gender is read or known here (rule 7).

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer = (typeof PRAYERS)[number];

/** How many days are set ahead, renewed each time the app opens (owner, 2026-12-27: long, so that someone who does not open
 *  the app keeps them). Android allows an app 500 waiting alarms: 300 here, 28 for the fasting reminders. */
export const PRAYER_HORIZON_DAYS = 60;

export interface PlannedPrayer {
  /** The same day and prayer always gives the same id, so planning again never doubles one. */
  id: string;
  prayer: Prayer;
  fireAt: Date;
  /** Dhuhr of a Friday: its text names Jumu'ah too, for everyone. */
  friday: boolean;
  /** On the last day that is set: its text asks to open the app. */
  last: boolean;
}

/** The prayer dates the plan looks at: from the day before `from`, because far north its Isha can begin after midnight. */
export const prayerReminderDays = (from: string, days = PRAYER_HORIZON_DAYS): string[] =>
  Array.from({ length: days + 1 }, (_, i) => addDays(from, i - 1));

/** The reminders still to come, in time order. `from`: today's prayer date. */
export function planPrayerReminders({
  now,
  from,
  prayers,
  timesOf,
  iftarDays,
  days = PRAYER_HORIZON_DAYS,
}: {
  now: Date;
  from: string;
  /** The prayers the person wants to be reminded of. */
  prayers: readonly Prayer[];
  /** Null for a prayer where the sun gives no time that day. */
  timesOf: (day: string) => Record<Prayer, Date | null>;
  /** Days with an iftar reminder: it comes at Maghrib and names it, so a second one would only double it. */
  iftarDays: ReadonlySet<string>;
  days?: number;
}): PlannedPrayer[] {
  if (prayers.length === 0) return [];
  const out: (PlannedPrayer & { day: string })[] = [];
  for (const day of prayerReminderDays(from, days)) {
    const times = timesOf(day);
    for (const prayer of prayers) {
      const fireAt = times[prayer];
      if (!fireAt || fireAt <= now) continue;
      if (prayer === 'maghrib' && iftarDays.has(day)) continue;
      const friday = prayer === 'dhuhr' && noonOf(day).getDay() === 5;
      out.push({ id: `${day}-${prayer}`, day, prayer, fireAt, friday, last: false });
    }
  }
  const lastDay = out.at(-1)?.day;
  return out
    .map(({ day, ...r }) => ({ ...r, last: day === lastDay }))
    .sort((a, b) => +a.fireAt - +b.fireAt);
}
