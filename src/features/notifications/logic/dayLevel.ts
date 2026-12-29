import { fastingDay, resolveHijriDay, type FastingDay, type HijriYmd } from '@bustandeen/core';

import { earlyEid } from '@/features/hijri/logic/answers';
import { readDisputedEid, readHijriInputs, readUnsettledEid } from '@/features/hijri/logic/inputs';
import { openDay } from '@/features/hijri/logic/openDay';
import { noonOf } from '@/lib/days';
import type { PrefStore } from '@/lib/prefs';

import type { ReminderLevel } from './fastingReminders';

export interface ReminderDay {
  hijri: HijriYmd;
  /** Core's own rule of the date. */
  rule: FastingDay;
  /** What a reminder may say about it. */
  level: ReminderLevel;
}

/** What kind of day a fast date is for the person's Hijri settings, as every reminder reads it. */
export function reminderDays(store: PrefStore): (day: string) => ReminderDay {
  const inputs = readHijriInputs(store);
  const unsettled = readUnsettledEid(store);
  const disputed = readDisputedEid(store);
  const levelOn = (day: string, rule: FastingDay): ReminderLevel => {
    const open = openDay(inputs, day);
    if (open) return open;
    // Eid only if the month began a day before Umm al-Qura's. In Ramadan most people fast that day, so the reminder says
    // "if" (owner, 2026-12-27); outside it there is none.
    const early = rule.level === 'haram' ? null : earlyEid(inputs, day);
    if (early === 'fitr' && rule.level === 'ramadan' && !disputed(day)) return 'fastOrEid';
    // May be Eid although the person's dates say otherwise: nothing asks for a fast.
    return early || unsettled(day) ? 'maybeEid' : rule.level;
  };
  return (day) => {
    const { hijri } = resolveHijriDay({ ...inputs, day });
    const rule = fastingDay(hijri, noonOf(day).getDay());
    return { hijri, rule, level: levelOn(day, rule) };
  };
}
