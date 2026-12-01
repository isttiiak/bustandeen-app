// The one place the Today's tab gets dates and events from. Screens know nothing about Hijri, Bengali,
// moon-sighting or day-boundary rules.
//
// TODO(core): back this with `@bustandeen/core` (EV-07): the place's calendar day, the Islamic day that
// changes at Maghrib, the country's moon-sighting records and the user's own adjustment. Until then the
// answers are SAMPLE DAYS that the website's own code produced on plain Umm al-Qura, and both days below are
// the phone's calendar date, which is what the website uses without a saved place.
//
// CLAUDE.md rule 5: no day here is the counter day (`zikrToday`) and none follows the day setting.

import { addDays } from '@/features/zikr/logic/day';

import {
  DEFAULT_WEEK,
  HOLIDAYS,
  NATIONAL_DAYS,
  WEEKS,
  type Holiday,
  type NationalDay,
  type SpecialDayId,
  type Week,
} from '../content/data';
import { SAMPLE_FROM, SAMPLE_ROWS } from '../content/sampleDays';

export { addDays };

export interface Ymd {
  year: number;
  month: number;
  day: number;
}

export type DayEvent =
  | { type: 'islamic'; id: SpecialDayId; night: boolean; listed: boolean }
  | { type: 'holiday'; holiday: Holiday }
  | { type: 'national'; day: NationalDay };

export interface EventDay {
  /** YYYY-MM-DD */
  ymd: string;
  hijri: Ymd;
  bengali: Ymd;
  islamic: readonly Extract<DayEvent, { type: 'islamic' }>[];
}

export interface UpcomingEvent {
  ymd: string;
  hijri: Ymd;
  daysAway: number;
  event: DayEvent;
}

/** Which kinds of day to show, and whose holidays and national days. */
export interface EventFilters {
  country: string | null;
  show: Readonly<Record<DayEvent['type'], boolean>>;
}

/** TODO(core): the user's country (profile, saved place, phone zone). Home's sample place is in Dhaka. */
export const SAMPLE_COUNTRY = 'BD';

function deviceYmd(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The calendar date: the grid, the English and Bengali dates, holidays and national days. TODO(core): `placeToday`. */
export const civilToday = (now: Date): string => deviceYmd(now);

/** The Islamic day: today's Hijri date and Islamic events. The next date from Maghrib. TODO(core): `getIslamicDay`. */
export const islamicToday = (now: Date): string => deviceYmd(now);

/** The two todays of this tab. Each kind of event counts from its own. */
export interface Today {
  civil: string;
  islamic: string;
}
export const todayFor = (type: DayEvent['type'], today: Today): string =>
  type === 'islamic' ? today.islamic : today.civil;

const utc = (ymd: string): number => Date.parse(`${ymd}T12:00:00Z`);
export const daysBetween = (from: string, to: string): number =>
  Math.round((utc(to) - utc(from)) / 86_400_000);

function parseYmd(s: string): Ymd {
  const [year = 0, month = 0, day = 0] = s.split('-').map(Number);
  return { year, month, day };
}

/** The dates and special days of a civil day; null outside the sample window. */
export function dayOf(ymd: string): EventDay | null {
  const row = SAMPLE_ROWS[daysBetween(SAMPLE_FROM, ymd)];
  if (row === undefined) return null;
  const [hijri = '', bengali = '', ids = ''] = row.split('|');
  return {
    ymd,
    hijri: parseYmd(hijri),
    bengali: parseYmd(bengali),
    islamic: ids
      ? ids.split(',').map((token) => ({
          type: 'islamic' as const,
          id: token.replace(/[~*]/g, '') as SpecialDayId,
          night: token.includes('~'),
          listed: token.includes('*'),
        }))
      : [],
  };
}

/** A day's events in the website's order: Islamic days, government holidays, national days. */
export function eventsOf(day: EventDay, { country, show }: EventFilters): DayEvent[] {
  const holidays = country && show.holiday ? (HOLIDAYS[country] ?? []) : [];
  const national = country && show.national ? (NATIONAL_DAYS[country] ?? []) : [];
  return [
    ...(show.islamic ? day.islamic : []),
    ...holidays
      .filter((h) => h.date === day.ymd)
      .map((holiday): DayEvent => ({ type: 'holiday', holiday })),
    ...national
      .filter((n) => n.monthDay === day.ymd.slice(5))
      .map((n): DayEvent => ({ type: 'national', day: n })),
  ];
}

/** What is today: the Islamic day's events, and the calendar date's holidays and national days. */
export function todayEvents(today: Today, filters: EventFilters): DayEvent[] {
  const islamic = dayOf(today.islamic);
  const civil = dayOf(today.civil);
  return [
    ...(islamic ? eventsOf(islamic, filters).filter((e) => e.type === 'islamic') : []),
    ...(civil ? eventsOf(civil, filters).filter((e) => e.type !== 'islamic') : []),
  ];
}

const WINDOW = 30;

/**
 * What is coming in the next 30 days, without weekly and monthly days (the website's list). Islamic days
 * come first, then the rest, each by date; when no Islamic day falls in the window the next one is added
 * however far it is (owner, 2026-11-29). Islamic days count from the Islamic day (CLAUDE.md rule 5).
 */
export function upcoming(today: Today, filters: EventFilters): UpcomingEvent[] {
  const islamic: UpcomingEvent[] = [];
  const others: UpcomingEvent[] = [];
  for (let n = 1; n <= WINDOW || (filters.show.islamic && islamic.length === 0); n++) {
    const day = dayOf(addDays(today.islamic, n));
    if (!day) break;
    for (const event of eventsOf(day, filters)) {
      if (event.type === 'islamic' && event.listed && (n <= WINDOW || islamic.length === 0)) {
        islamic.push({ ymd: day.ymd, hijri: day.hijri, daysAway: n, event });
      }
    }
  }
  for (let n = 1; n <= WINDOW; n++) {
    const day = dayOf(addDays(today.civil, n));
    if (!day) break;
    for (const event of eventsOf(day, filters)) {
      if (event.type !== 'islamic') {
        others.push({ ymd: day.ymd, hijri: day.hijri, daysAway: n, event });
      }
    }
  }
  return [...islamic, ...others];
}

export interface HijriMonthView {
  /** Days in this month in the sample (29 or 30). */
  length: number;
  /** Days of the month that carry a monthly or yearly Islamic day. */
  marked: ReadonlySet<number>;
}

const WEEKLY: ReadonlySet<SpecialDayId> = new Set<SpecialDayId>(['friday', 'fast_mon_thu']);

/** The Hijri month `day` is in. */
export function hijriMonthOf(day: EventDay, showIslamic = true): HijriMonthView {
  const first = addDays(day.ymd, 1 - day.hijri.day);
  const marked = new Set<number>();
  let length = 0;
  for (let i = 0; i < 30; i++) {
    const d = dayOf(addDays(first, i));
    if (!d || d.hijri.month !== day.hijri.month || d.hijri.year !== day.hijri.year) break;
    length = d.hijri.day;
    if (showIslamic && d.islamic.some((e) => !WEEKLY.has(e.id))) marked.add(d.hijri.day);
  }
  return { length, marked };
}

/** The days the month grid and the lists mark: the website leaves the weekly ones out there. */
export function calendarEventsOf(day: EventDay, filters: EventFilters): DayEvent[] {
  return eventsOf(day, filters).filter((e) => e.type !== 'islamic' || !WEEKLY.has(e.id));
}

/** The days a list of coming months names: no weekly or monthly days, the ten days once. */
export function listedEventsOf(day: EventDay, filters: EventFilters): DayEvent[] {
  return eventsOf(day, filters).filter((e) => e.type !== 'islamic' || e.listed);
}

/** The first day from `from` on (that day included) that is this special day; null outside the sample. */
export function nextDayOf(id: SpecialDayId, from: string): EventDay | null {
  for (let n = 0; ; n++) {
    const day = dayOf(addDays(from, n));
    if (!day || day.islamic.some((e) => e.id === id)) return day;
  }
}

/** The calendars a month grid can follow. */
export type GridKind = 'greg' | 'hijri';

const monthKey = (d: EventDay, kind: GridKind) =>
  kind === 'greg' ? d.ymd.slice(0, 7) : `${d.hijri.year}-${d.hijri.month}`;

/** Every day of the month `anchor` falls in; empty outside the sample. */
export function monthDays(anchor: string, kind: GridKind): EventDay[] {
  const at = dayOf(anchor);
  if (!at) return [];
  const key = monthKey(at, kind);
  const out = [at];
  for (let d = dayOf(addDays(at.ymd, -1)); d && monthKey(d, kind) === key;) {
    out.unshift(d);
    d = dayOf(addDays(d.ymd, -1));
  }
  for (let d = dayOf(addDays(at.ymd, 1)); d && monthKey(d, kind) === key;) {
    out.push(d);
    d = dayOf(addDays(d.ymd, 1));
  }
  return out;
}

/**
 * The first day of the month before or after; null past the years the website shows (last year to next
 * year of `today`; a month that overlaps them still counts).
 */
export function stepMonth(
  anchor: string,
  kind: GridKind,
  step: -1 | 1,
  today: string
): string | null {
  const days = monthDays(anchor, kind);
  const edge = step === 1 ? days.at(-1) : days[0];
  if (!edge) return null;
  const month = monthDays(addDays(edge.ymd, step), kind);
  const first = month[0];
  const last = month.at(-1);
  if (!first || !last) return null;
  const year = Number(today.slice(0, 4));
  return first.ymd <= `${year + 1}-12-31` && last.ymd >= `${year - 1}-01-01` ? first.ymd : null;
}

/** 0 = Sunday ... 6 = Saturday */
export const weekdayOf = (ymd: string): number => new Date(utc(ymd)).getUTCDay();

export const weekOf = (country: string | null): Week =>
  (country ? WEEKS[country] : undefined) ?? DEFAULT_WEEK;

/** Years in view that have no holiday list yet, for a country that has lists. */
export function missingHolidayYears(days: readonly EventDay[], country: string | null): number[] {
  const have = new Set((country ? (HOLIDAYS[country] ?? []) : []).map((h) => h.date.slice(0, 4)));
  if (have.size === 0) return [];
  return [...new Set(days.map((d) => d.ymd.slice(0, 4)))].filter((y) => !have.has(y)).map(Number);
}

export const hasHolidays = (country: string | null): boolean => !!country && !!HOLIDAYS[country];
export const hasNationalDays = (country: string | null): boolean =>
  !!country && !!NATIONAL_DAYS[country]?.length;
