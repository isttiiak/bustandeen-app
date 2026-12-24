import {
  addDays,
  bengaliDate,
  bengaliMonthLength,
  calendarDays,
  calendarWindow,
  dayEvents,
  leadingBlanks,
  monthDays,
  monthInWindow,
  stepMonth,
  upcomingEvents,
  weekdayOrder,
  type CalendarEvent,
  type CalendarEventFilters,
  type CalendarKind,
  type CountryDays,
  type DayResolver,
  type HijriInputs,
  type HolidayDate,
  type NationalDate,
} from '@bustandeen/core';

import fixtureJson from '../../../../packages/core/fixtures/calendar.json';

import { collector } from './fasting';
import type { GoldenPart } from './hijri';

// Replays core's calendar golden vectors (`packages/core/fixtures/calendar.json`, recorded from the website v5.210.0 on
// Node in Asia/Dhaka, core 0.14.0) against core as this engine runs it: Jest on Node, and Hermes on a phone through
// the dev screen. Every case takes its day as input, so they are zone-free; the Hijri dates go through Umm al-Qura
// (Intl `islamic-umalqura`). Any difference is a finding: stop and report, never adjust the app.
// Development and tests only: nothing outside `src/features/dev` and the tests imports this file.

type MonthRow = [string, number, string, string, boolean];
interface Named {
  en: string;
}
type Holiday = HolidayDate & Named;
type National = NationalDate & Named;
export interface CalendarFixture {
  bengali: [string, number, number, number][];
  bengaliLengths: [number, number[]][];
  cases: (HijriInputs & {
    name: string;
    days: [string, number, number, number, number, string, string | null][];
    hijriMonths: MonthRow[];
  })[];
  months: { greg: MonthRow[]; bn: MonthRow[] };
  weekdayOrder: number[][];
  leadingBlanks: number[][];
  window: [string, string, string][];
  local: Record<string, CountryDays<Holiday, National>>;
  events: {
    case: string;
    filters: {
      name: string;
      filters: CalendarEventFilters & { country: string | null };
      rows: [string, string[]][];
    }[];
    upcoming: [string, string[]][];
  }[];
}

// JSON gives arrays where the fixture has fixed tuples, hence the cast through unknown.
export const calendarFixture = fixtureJson as unknown as CalendarFixture;

/** The Bengali date of each recorded day, and the days of each recorded year's months. */
export function replayBengali(f: CalendarFixture = calendarFixture): GoldenPart {
  const c = collector('bengali');
  for (const [ymd, ...want] of f.bengali) {
    const b = bengaliDate(ymd);
    c.check([b.year, b.month, b.day], want, ymd);
  }
  for (const [year, want] of f.bengaliLengths) {
    c.check(
      want.map((_, i) => bengaliMonthLength(year, i + 1)),
      want,
      `lengths of ${year}`
    );
  }
  return c.done();
}

/** Each recorded day's weekday, Hijri date and where that comes from, in each Hijri setting. */
export function replayDays(f: CalendarFixture = calendarFixture): GoldenPart {
  const c = collector('calendar days');
  for (const k of f.cases) {
    const day = calendarDays(k);
    for (const [ymd, ...want] of k.days) {
      const d = day(ymd);
      const { year, month, day: n } = d.hijri;
      c.check(
        [d.weekday, year, month, n, d.hijriSource, d.record?.id ?? null],
        want,
        `${k.name} ${ymd}`
      );
    }
  }
  return c.done();
}

/** Each recorded month's first day, length, neighbours and place in the window; then the grid helpers. */
export function replayMonths(f: CalendarFixture = calendarFixture): GoldenPart {
  const c = collector('months');
  const w = calendarWindow('2026-10-15');
  const check = (rows: MonthRow[], kind: CalendarKind, day: DayResolver, name: string) => {
    for (const row of rows) {
      const anchor = addDays(row[0], 10);
      const m = monthDays(anchor, kind, day);
      c.check(
        [
          m[0]?.ymd ?? null,
          m.length,
          stepMonth(anchor, kind, -1, day),
          stepMonth(anchor, kind, 1, day),
          monthInWindow(m, w),
        ],
        row,
        `${name} ${kind} ${row[0]}`
      );
    }
  };
  for (const k of f.cases) check(k.hijriMonths, 'hijri', calendarDays(k), k.name);
  const day = calendarDays(f.cases[0]!);
  check(f.months.greg, 'greg', day, '');
  check(f.months.bn, 'bn', day, '');
  f.weekdayOrder.forEach((want, start) => c.check(weekdayOrder(start), want, `week ${start}`));
  f.leadingBlanks.forEach((want, first) =>
    c.check(
      want.map((_, start) => leadingBlanks(first, start)),
      want,
      `blanks ${first}`
    )
  );
  for (const [today, ...want] of f.window) {
    const { from, to } = calendarWindow(today);
    c.check([from, to], want, `window ${today}`);
  }
  return c.done();
}

const label = (e: CalendarEvent<Holiday, National>): string =>
  e.type === 'islamic'
    ? `islamic:${e.id}${e.night ? ':night' : ''}${e.recurring ? ':recurring' : ''}`
    : e.type === 'holiday'
      ? `holiday:${e.holiday.en}`
      : `national:${e.day.en}`;

/** The events of every day of 2026 and 2027 under each filter, and the 30 days after each month's 1st. */
export function replayEvents(f: CalendarFixture = calendarFixture): GoldenPart {
  const c = collector('events');
  const localOf = (country: string | null) => (country && f.local[country]) || null;
  for (const e of f.events) {
    const inputs = f.cases.find((k) => k.name === e.case);
    if (!inputs) {
      c.check(null, e.case, 'case');
      continue;
    }
    const day = calendarDays(inputs);
    for (const { name, filters, rows } of e.filters) {
      const want = new Map(rows);
      for (let d = '2026-01-01'; d <= '2027-12-31'; d = addDays(d, 1)) {
        const got = dayEvents(day(d), filters, localOf(filters.country)).map(label);
        c.check(got, want.get(d) ?? [], `${e.case}, ${name} ${d}`);
      }
    }
    const all = e.filters[0]!.filters;
    for (const [from, want] of e.upcoming) {
      const next = Array.from({ length: 30 }, (_, n) => day(addDays(from, n + 1)));
      const got = upcomingEvents(next, all, localOf(all.country));
      c.check(
        got.map((x) => `${x.day.ymd} ${label(x.event)}`),
        want,
        `${e.case}, after ${from}`
      );
    }
  }
  return c.done();
}
