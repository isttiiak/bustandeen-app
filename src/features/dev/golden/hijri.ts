import {
  autoHijriCountry,
  countryCodeFromName,
  loadZoneLookup,
  resolveHijriDay,
  resolveHijriToday,
  type HijriDaySource,
  type MoonSightingRecord,
} from '@bustandeen/core';

import fixtureJson from '../../../../packages/core/fixtures/hijri.json';

// Replays core's Hijri golden vectors (`packages/core/fixtures/hijri.json`, recorded from the website on Node in
// Asia/Dhaka) against core as this engine runs it: Jest on Node, and Hermes on a phone through the dev screen
// (task P2-09). Any difference is a fiqh-level finding: stop and report, never adjust the app.
// Development and tests only: nothing outside `src/features/dev` and the tests imports this file.

type Source = HijriDaySource['source'];
type Answer = [number, number, number, number, Source, string | null];
interface Inputs {
  name: string;
  manual: boolean;
  userOffset: number;
  country: string | null;
  records: MoonSightingRecord[];
}
export interface HijriFixture {
  zone: string;
  resolve: (Inputs & { days: [string, ...Answer][] })[];
  country: [string | null, string][];
  today: (Inputs & {
    place: { latitude: number; longitude: number } | null;
    rows: [number, string, ...Answer][];
  })[];
}

export interface GoldenPart {
  part:
    | 'resolve'
    | 'country'
    | 'today'
    | 'fasting day'
    | 'special days'
    | 'ramadan window'
    | 'certain'
    | 'bengali'
    | 'calendar days'
    | 'months'
    | 'events';
  checked: number;
  /** Why some cases were not run here (the phone is not in the recorded zone). */
  skipped: string | null;
  diffs: string[];
}

// JSON gives arrays where the fixture has fixed tuples, hence the cast through unknown.
export const hijriFixture = fixtureJson as unknown as HijriFixture;

const answer = (s: HijriDaySource): Answer => [
  s.hijri.year,
  s.hijri.month,
  s.hijri.day,
  s.offset,
  s.source,
  s.record?.id ?? null,
];
const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Diffs listed in full up to this many per part; the count is always exact. */
const MAX_LISTED = 20;

function push(diffs: string[], line: string, count: { n: number }) {
  count.n += 1;
  if (diffs.length < MAX_LISTED) diffs.push(line);
}

/** Every recorded day of every case: the rule and Umm al-Qura itself (Intl `islamic-umalqura`). Zone-free. */
export function replayResolve(f: HijriFixture = hijriFixture): GoldenPart {
  const diffs: string[] = [];
  const count = { n: 0 };
  let checked = 0;
  for (const c of f.resolve) {
    for (const [day, ...recorded] of c.days) {
      checked += 1;
      const got = answer(resolveHijriDay({ ...c, day }));
      if (!same(got, recorded))
        push(diffs, `${c.name} ${day}: ${got.join(',')} ≠ ${recorded.join(',')}`, count);
    }
  }
  return { part: 'resolve', checked, skipped: null, diffs: withCount(diffs, count.n) };
}

/** Profile country names (core's static table since 0.11.0, so Hermes needs no Intl.DisplayNames). Cases that fall back to the phone's zone run only in the recorded
 *  zone, since the answer is the zone's country. */
export function replayCountry(f: HijriFixture = hijriFixture): GoldenPart {
  const diffs: string[] = [];
  const count = { n: 0 };
  let checked = 0;
  const inZone = phoneZone() === f.zone;
  let skipped = 0;
  for (const [name, code] of f.country) {
    // No country by that name: core falls back to the saved place's or the phone's zone.
    if (countryCodeFromName(name) === null && !inZone) {
      skipped += 1;
      continue;
    }
    checked += 1;
    const got = autoHijriCountry(name);
    if (got !== code) push(diffs, `${JSON.stringify(name)}: ${String(got)} ≠ ${code}`, count);
  }
  return {
    part: 'country',
    checked,
    skipped: skipped
      ? `${skipped} zone fallbacks need the phone in ${f.zone} (it is in ${phoneZone()})`
      : null,
    diffs: withCount(diffs, count.n),
  };
}

/**
 * The Hijri date of the Islamic day at each recorded moment, with the recorded saved place. `withPlace` sets the
 * place core reads for the duration of `run` and restores the previous one (the dev screen uses the phone's real
 * store). A case without a place depends on the phone's zone: it runs only in the recorded zone.
 */
export async function replayToday(
  withPlace: (place: HijriFixture['today'][number]['place'], run: () => void) => void,
  f: HijriFixture = hijriFixture
): Promise<GoldenPart> {
  await loadZoneLookup();
  const diffs: string[] = [];
  const count = { n: 0 };
  let checked = 0;
  let skipped = 0;
  const inZone = phoneZone() === f.zone;
  for (const c of f.today) {
    if (!c.place && !inZone) {
      skipped += c.rows.length;
      continue;
    }
    withPlace(c.place, () => {
      for (const [at, , ...recorded] of c.rows) {
        checked += 1;
        const got = answer(resolveHijriToday(c, new Date(at)));
        if (!same(got, recorded)) {
          push(
            diffs,
            `${c.name} ${new Date(at).toISOString()}: ${got.join(',')} ≠ ${recorded.join(',')}`,
            count
          );
        }
      }
    });
  }
  return {
    part: 'today',
    checked,
    skipped: skipped ? `${skipped} moments without a place need the phone in ${f.zone}` : null,
    diffs: withCount(diffs, count.n),
  };
}

function withCount(diffs: string[], n: number): string[] {
  return n > diffs.length ? [...diffs, `... ${n - diffs.length} more`] : diffs;
}
