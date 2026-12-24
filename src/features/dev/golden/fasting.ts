import {
  fastingDay,
  ramadanWindow,
  resolveHijriDay,
  specialDayIds,
  type MoonSightingRecord,
} from '@bustandeen/core';

import fixtureJson from '../../../../packages/core/fixtures/fasting.json';

import type { GoldenPart } from './hijri';

// Replays core's fasting golden vectors (`packages/core/fixtures/fasting.json`, recorded from the website v5.208.0 on
// Node in Asia/Dhaka, core 0.12.0) against core as this engine runs it: Jest on Node, and Hermes on a phone through
// the dev screen. The fasting day and the special days take the Hijri date as input, so they are zone-free; the
// Ramadan window and `certain` go through Umm al-Qura (Intl `islamic-umalqura`) and the moon-sighting rule. Any
// difference is a fiqh-level finding: stop and report, never adjust the app.
// Development and tests only: nothing outside `src/features/dev` and the tests imports this file.

interface Inputs {
  name: string;
  manual: boolean;
  userOffset: number;
  country: string | null;
  records: MoonSightingRecord[];
}
type DayRow = [number | null, number | null, number, string, string | null, string[], string[]];
type SpecialRow = [number | null, number | null, number, string[]];
type RamadanRow = [string, boolean, number | null, string | null, number, number, number | null];
type CertainRow = [string, number, number, number, boolean];
export interface FastingFixture {
  zone: string;
  day: DayRow[];
  special: SpecialRow[];
  ramadan: (Inputs & { rows: RamadanRow[] })[];
  certain: { name: string; rows: CertainRow[] }[];
}

// JSON gives arrays where the fixture has fixed tuples, hence the cast through unknown.
export const fastingFixture = fixtureJson as unknown as FastingFixture;

const hijriOf = (m: number | null, d: number | null) =>
  m === null || d === null ? null : { month: m, day: d };
/** Deep equality for the fixture's small arrays of numbers, strings, booleans and nulls. */
const same = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((v, i) => same(v, b[i]))
    : a === b;
const MAX_LISTED = 20;

export function collector(part: GoldenPart['part']) {
  const diffs: string[] = [];
  let n = 0;
  let checked = 0;
  return {
    check(got: unknown, want: unknown, label: string) {
      checked += 1;
      if (same(got, want)) return;
      n += 1;
      if (diffs.length < MAX_LISTED)
        diffs.push(`${label}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
    },
    done(): GoldenPart {
      return {
        part,
        checked,
        skipped: null,
        diffs: n > diffs.length ? [...diffs, `... ${n - diffs.length} more`] : diffs,
      };
    },
  };
}

/** Which fasting day it is, for every Hijri month and day on every weekday (and with no Hijri date). */
export function replayFastingDay(f: FastingFixture = fastingFixture): GoldenPart {
  const c = collector('fasting day');
  for (const [m, d, weekday, ...want] of f.day) {
    const r = fastingDay(hijriOf(m, d), weekday);
    c.check([r.level, r.haram, r.recommended, r.cautions], want, `${m}/${d} weekday ${weekday}`);
  }
  return c.done();
}

/** The special days on the same grid. */
export function replaySpecialDays(f: FastingFixture = fastingFixture): GoldenPart {
  const c = collector('special days');
  for (const [m, d, weekday, want] of f.special) {
    c.check(specialDayIds(hijriOf(m, d), weekday), want, `${m}/${d} weekday ${weekday}`);
  }
  return c.done();
}

/** The Ramadan window on every recorded fast date, for each Hijri setting. */
export function replayRamadanWindow(f: FastingFixture = fastingFixture): GoldenPart {
  const c = collector('ramadan window');
  for (const k of f.ramadan) {
    const of = (day: string) => resolveHijriDay({ ...k, day }).hijri;
    for (const [today, ...want] of k.rows) {
      const w = ramadanWindow(today, of);
      const shaped = w.days.every(
        (x, i) =>
          x.dayNumber === i + 1 && x.isOdd === ((i + 1) % 2 === 1) && x.isLastTen === i + 1 >= 21
      );
      c.check(
        [
          w.active,
          w.todayNumber,
          w.days[0]?.date ?? null,
          w.days.length,
          w.daysUntil,
          w.hijriYear,
          shaped,
        ],
        [...want, true],
        `${k.name} ${today}`
      );
    }
  }
  return c.done();
}

/** Whether each day's Hijri date is known or a forecast (core 0.12.0), with the Ramadan cases' inputs. */
export function replayCertain(f: FastingFixture = fastingFixture): GoldenPart {
  const c = collector('certain');
  f.certain.forEach((k, i) => {
    const inputs = f.ramadan[i];
    if (!inputs || inputs.name !== k.name) {
      c.check(inputs?.name ?? null, k.name, 'case order');
      return;
    }
    for (const [day, ...want] of k.rows) {
      const s = resolveHijriDay({ ...inputs, day });
      c.check([s.hijri.year, s.hijri.month, s.hijri.day, s.certain], want, `${k.name} ${day}`);
    }
  });
  return c.done();
}
