import {
  haramFast,
  ramadanWindow,
  resolveHijriDay,
  type HijriInputs,
  type HijriYmd,
  type RamadanWindow,
} from '@bustandeen/core';

import { addDays } from '@/lib/days';

import { earlyEid, isOwnRecord, mayBeUnansweredEid, type PersonInputs } from './answers';

// Ramadan has 29 or 30 days, and which one is known only when Shawwāl is announced, on the evening of the 29th fast.
// Until this phone has read that announcement, core shows a forecast. This file only says which days that forecast
// leaves open, so no screen calls a day Eid, or a day to fast, before it is known. It decides nothing itself.

/** `thirtieth`: the 30th fast or Eid. `maybeEid`: the day after it, Eid or 2 Shawwāl. */
export type OpenDay = 'thirtieth' | 'maybeEid';

const is = (h: HijriYmd, month: number, day: number) => h.month === month && h.day === day;

/** Whether the country's announcements fix this day, and agree with the date the person sees. A person's own
 *  adjustment is not an announcement: core calls it certain, but it settles nothing here. */
export function isAnnounced(inputs: HijriInputs, day: string): boolean {
  const auto = resolveHijriDay({ ...inputs, manual: false, day });
  if (!auto.certain) return false;
  const own = resolveHijriDay({ ...inputs, day }).hijri;
  return is(auto.hijri, own.month, own.day);
}

/** The day after the 29th fast, whatever the forecast calls it. */
function followsThe29th(inputs: HijriInputs, day: string): boolean {
  const { hijri } = resolveHijriDay({ ...inputs, day });
  if (is(hijri, 9, 30)) return true;
  return is(hijri, 10, 1) && is(resolveHijriDay({ ...inputs, day: addDays(day, -1) }).hijri, 9, 29);
}

/** What the end of Ramadan leaves open about a day; null for every other day. */
export function openDay(inputs: HijriInputs, day: string): OpenDay | null {
  if (followsThe29th(inputs, day)) return isAnnounced(inputs, day) ? null : 'thirtieth';
  const before = addDays(day, -1);
  if (!followsThe29th(inputs, before) || isAnnounced(inputs, before)) return null;
  return isAnnounced(inputs, day) ? null : 'maybeEid';
}

/**
 * Whether no sunnah fast is suggested on this day, because it is or may be Eid where the person lives. Besides the days
 * their own date leaves open, that is, whatever their own adjustment says:
 *  - a day the country's announcements leave open, or fix as one on which fasting is ḥarām;
 *  - where the country has no record at all, or only the person's answer from before this Ramadan, one day more: its
 *    Ramadan may have begun a day after Umm al-Qura's;
 *  - a day that may be Eid because they answered for an earlier month only (`mayBeUnansweredEid`);
 *  - a day the entered announcements call Eid, also where the person's answer says otherwise.
 * It only withholds a suggestion. The date shown and what may be logged stay the person's own.
 */
export function mayBeEid({ announced, ...inputs }: PersonInputs, day: string): boolean {
  if (openDay(inputs, day) || mayBeUnansweredEid({ ...inputs, announced }, day)) return true;
  if (announced) {
    const entered = { ...inputs, records: announced };
    const it = resolveHijriDay({ ...entered, day });
    if (it.certain && haramFast(it.hijri)) return true;
    if (it.source === 'country' && openDay(entered, day)) return true;
  }
  const country = { ...inputs, manual: false, userOffset: 0 };
  if (openDay(country, day)) return true;
  const { hijri, certain, source, record } = resolveHijriDay({ ...country, day });
  if (certain && haramFast(hijri)) return true;
  const before = (r: { hijriYear: number; hijriMonth: number }) =>
    r.hijriYear * 12 + r.hijriMonth < hijri.year * 12 + 9;
  const unknownStart = source === 'none' || (!!record && isOwnRecord(record) && before(record));
  return unknownStart && openDay(country, addDays(day, -1)) === 'maybeEid';
}

/** Whether no sunnah fast is suggested on this day: it may be Eid, also where the month began a day before Umm al-Qura's. */
export const noFastSuggested = (inputs: PersonInputs, day: string): boolean =>
  mayBeEid(inputs, day) || earlyEid(inputs, day) !== null;

/** Core's Ramadan with the possible 30th as its last day. */
export interface OpenRamadan extends RamadanWindow {
  /** The date of that day while it is not known; null once it is settled. */
  possible30: string | null;
}

export function openRamadan(today: string, inputs: HijriInputs): OpenRamadan {
  const hijriOf = (day: string) => resolveHijriDay({ ...inputs, day }).hijri;
  const onThe30th = openDay(inputs, today) === 'thirtieth';
  // On the 30th itself core may already be past the month, so it is read from the day before.
  const w = ramadanWindow(onThe30th ? addDays(today, -1) : today, hijriOf);
  const sure = w.days.slice(0, 29);
  const last = sure[28];
  const date = last ? addDays(last.date, 1) : null;
  const possible30 = date && openDay(inputs, date) === 'thirtieth' ? date : null;
  return {
    ...w,
    todayNumber: onThe30th ? 30 : w.todayNumber,
    days: possible30
      ? [...sure, { date: possible30, dayNumber: 30, isOdd: false, isLastTen: true }]
      : w.days,
    possible30,
  };
}
