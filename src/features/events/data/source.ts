// The one place the Today's tab gets dates and events from. The rules are core's (EV-07, P7-12): the three dates of a
// day under the person's Hijri inputs, a month's days, and which events fall on a day and in which order. The names,
// the holiday lists and the national days are the website's content (`../content/data`), passed to core.
// `DayResolver` (core `calendarDays`) is a day's dates for one set of Hijri inputs: `../hooks/useCalendar`.

import {
  calendarWindow,
  dayEvents,
  daysBetween,
  monthDays as coreMonthDays,
  monthInWindow,
  specialDayIds,
  stepMonth as coreStepMonth,
  upcomingEvents,
  type CalendarDay,
  type CalendarEvent,
  type CountryDays,
  type DayResolver,
  type HijriYmd,
} from '@bustandeen/core';

import { addDays } from '@/lib/days';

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

export { addDays, daysBetween };
export type { DayResolver };

export type Ymd = HijriYmd;
export type EventDay = CalendarDay;
export type DayEvent = CalendarEvent<Holiday, NationalDay>;

/** How an event is shown. An optional holiday is its own kind: it is not a day off for everyone (web `eventKind`). */
export type EventKind = DayEvent['type'] | 'optional';
export const eventKind = (e: DayEvent): EventKind =>
  e.type === 'holiday' && e.holiday.kind === 'optional' ? 'optional' : e.type;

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

/** Whose holidays and week to show when neither the place nor the phone says (D36: Bangladesh first). */
export const DEFAULT_COUNTRY = 'BD';

/** The two todays of this tab. Each kind of event counts from its own. */
export interface Today {
  civil: string;
  islamic: string;
}
export const todayFor = (type: DayEvent['type'], today: Today): string =>
  type === 'islamic' ? today.islamic : today.civil;

/** The website's lists in the shape core takes: holidays by year. */
const LOCAL: ReadonlyMap<string, CountryDays<Holiday, NationalDay>> = new Map(
  [...new Set([...Object.keys(HOLIDAYS), ...Object.keys(NATIONAL_DAYS)])].map((country) => {
    const years = new Map<number, Holiday[]>();
    for (const h of HOLIDAYS[country] ?? []) {
      const year = Number(h.date.slice(0, 4));
      years.set(year, [...(years.get(year) ?? []), h]);
    }
    return [
      country,
      {
        holidays: [...years].map(([year, holidays]) => ({ year, holidays })),
        national: NATIONAL_DAYS[country] ?? [],
      },
    ];
  })
);
const localOf = (country: string | null) => (country && LOCAL.get(country)) || null;

const coreFilters = ({ show }: EventFilters, weekly: boolean) => ({
  islamic: show.islamic,
  holidays: show.holiday,
  national: show.national,
  fridays: weekly,
  monThu: weekly,
});

/** A day's events in the website's order: Islamic days, government holidays, national days. */
export const eventsOf = (day: EventDay, filters: EventFilters): DayEvent[] =>
  dayEvents(day, coreFilters(filters, true), localOf(filters.country));

/** Without the Monday and Thursday fast: for a day that may be Eid. */
export const withoutFasts = (events: readonly DayEvent[]): DayEvent[] =>
  events.filter((e) => e.type !== 'islamic' || e.id !== 'fast_mon_thu');

/** The days the month grid and the lists mark: the website leaves the weekly ones out there. */
export const calendarEventsOf = (day: EventDay, filters: EventFilters): DayEvent[] =>
  dayEvents(day, coreFilters(filters, false), localOf(filters.country));

/** The days a list of coming months names: no weekly or monthly days, the ten days once. */
export const listedEventsOf = (day: EventDay, filters: EventFilters): DayEvent[] =>
  upcomingEvents([day], coreFilters(filters, false), localOf(filters.country)).map((x) => x.event);

/** What is today: the Islamic day's events, and the calendar date's holidays and national days. */
export function todayEvents(day: DayResolver, today: Today, filters: EventFilters): DayEvent[] {
  return [
    ...eventsOf(day(today.islamic), filters).filter((e) => e.type === 'islamic'),
    ...eventsOf(day(today.civil), filters).filter((e) => e.type !== 'islamic'),
  ];
}

const WINDOW = 30;
/** More than a Hijri year (355 days at most) with any adjustment: every special day falls within it. */
const HIJRI_YEAR = 360;

/**
 * What is coming in the next 30 days, without weekly and monthly days (the website's list). Islamic days
 * come first, then the rest, each by date; when no Islamic day falls in the window the next one is added
 * however far it is (owner, 2026-11-29). Islamic days count from the Islamic day (CLAUDE.md rule 5).
 */
export function upcoming(day: DayResolver, today: Today, filters: EventFilters): UpcomingEvent[] {
  const rows = (from: string, n: number, islamic: boolean): UpcomingEvent[] => {
    const d = day(addDays(from, n));
    return listedEventsOf(d, filters)
      .filter((event) => (event.type === 'islamic') === islamic)
      .map((event) => ({ ymd: d.ymd, hijri: d.hijri, daysAway: n, event }));
  };
  const islamic: UpcomingEvent[] = [];
  if (filters.show.islamic) {
    for (let n = 1; n <= WINDOW || (islamic.length === 0 && n <= HIJRI_YEAR); n++) {
      islamic.push(...rows(today.islamic, n, true));
    }
  }
  const others: UpcomingEvent[] = [];
  for (let n = 1; n <= WINDOW; n++) others.push(...rows(today.civil, n, false));
  return [...islamic, ...others];
}

export interface HijriMonthView {
  /** Days in this month: 29 or 30. */
  length: number;
  /** Days of the month that carry a monthly or yearly Islamic day. */
  marked: ReadonlySet<number>;
}

const ISLAMIC_ONLY: EventFilters = {
  country: null,
  show: { islamic: true, holiday: false, national: false },
};

/** The Hijri month `ymd` is in. */
export function hijriMonthOf(day: DayResolver, ymd: string, showIslamic = true): HijriMonthView {
  const days = coreMonthDays(ymd, 'hijri', day);
  return {
    length: days.length,
    marked: new Set(
      showIslamic
        ? days.filter((d) => calendarEventsOf(d, ISLAMIC_ONLY).length > 0).map((d) => d.hijri.day)
        : []
    ),
  };
}

export const isSpecialOn = (day: EventDay, id: SpecialDayId): boolean =>
  specialDayIds(day.hijri, day.weekday).includes(id);

/** The first day from `from` on (that day included) that is this special day; null when none is within a year. */
export function nextDayOf(
  day: DayResolver,
  id: SpecialDayId,
  from: string,
  skip: (ymd: string) => boolean = () => false
): EventDay | null {
  for (let n = 0; n <= HIJRI_YEAR; n++) {
    const d = day(addDays(from, n));
    if (isSpecialOn(d, id) && !skip(d.ymd)) return d;
  }
  return null;
}

/** The calendars a month grid can follow. */
export type GridKind = 'greg' | 'hijri';

/** Every day of the month `anchor` falls in. */
export const monthDays = (day: DayResolver, anchor: string, kind: GridKind): EventDay[] =>
  coreMonthDays(anchor, kind, day);

/** Whether a day is in the years the website shows: last year to next year of `today`. */
export function inYearsShown(ymd: string, today: string): boolean {
  const w = calendarWindow(today);
  return w.from <= ymd && ymd <= w.to;
}

/** The first day of the month before or after; null past the years shown (a month that overlaps them counts). */
export function stepMonth(
  day: DayResolver,
  anchor: string,
  kind: GridKind,
  step: -1 | 1,
  today: string
): string | null {
  const first = coreStepMonth(anchor, kind, step, day);
  return monthInWindow(coreMonthDays(first, kind, day), calendarWindow(today)) ? first : null;
}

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
