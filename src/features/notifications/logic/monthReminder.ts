import { monthKey, type Question } from '@/features/hijri/logic/answers';

// When the reminder to say when a month began fires: once a month, an hour after Maghrib, on the evening the first of the
// two likely dates can begin. It only asks; it never says that a day is Eid or a fast. Pure: the caller gives the times.

/** Announcements come after Maghrib, so not at once. */
export const AFTER_MAGHRIB_MIN = 60;

export interface PlannedMonthReminder {
  /** The same month always gives the same id, so planning again never doubles one. */
  id: string;
  fireAt: Date;
  question: Question;
}

export function planMonthReminders(
  now: Date,
  coming: readonly { evening: string; question: Question }[],
  /** Null where the sun gives no Maghrib. */
  maghribOf: (day: string) => Date | null
): PlannedMonthReminder[] {
  return coming.flatMap(({ evening, question }) => {
    const maghrib = maghribOf(evening);
    if (!maghrib) return [];
    const fireAt = new Date(maghrib.getTime() + AFTER_MAGHRIB_MIN * 60_000);
    return fireAt > now ? [{ id: monthKey(question.month), fireAt, question }] : [];
  });
}
