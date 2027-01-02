// Regenerates src/features/events/content/data.ts from the website's own calendar modules: names, holiday lists,
// national days and week starts, so the app holds no hand-typed special days (CLAUDE.md rule 3). The rules come from
// @bustandeen/core. Reads the web repo (read-only) at a git ref through `git show` and runs its code with Node's type
// stripping.
// Usage: npm run events:content [-- <web-ref>]   (default ref: main; web repo at ../bustandeen)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ref = process.argv[2] ?? 'main';
const web = process.env.BUSTANDEEN_WEB ?? '../bustandeen';
const SRC = 'frontend/src';
const git = (...args) => execFileSync('git', ['-C', web, ...args], { encoding: 'utf8' });
const show = (path) => git('show', `${ref}:${SRC}/${path}`);
// The website's modules read core by name: here that is the app's synced copy.
const core = pathToFileURL(join(process.cwd(), 'packages/core/dist/esm/index.js')).href;
const commit = git('rev-parse', '--short', ref).trim();

const MODULES = [
  'utils/bengaliCalendar',
  'utils/calendarPrefs',
  'data/calendar/bd',
  'data/calendar/nationalDays',
];

const dir = mkdtempSync(join(tmpdir(), 'events-content-'));
try {
  // All modules side by side, so their relative imports are pointed at the flat folder.
  for (const m of MODULES) {
    const flat = show(`${m}.ts`)
      .replace(/from '\.{1,2}\/(?:[\w/]+\/)?(\w+)\.js'/g, "from './$1.ts'")
      .replaceAll("from '@bustandeen/core'", `from '${core}'`);
    writeFileSync(join(dir, `${m.split('/').pop()}.ts`), flat);
  }
  const load = (name) => import(join(dir, `${name}.ts`));
  const { defaultWeek } = await load('calendarPrefs');
  const { BENGALI_MONTHS } = await load('bengaliCalendar');
  const { BD_HOLIDAY_YEARS, BD_NATIONAL_DAYS } = await load('bd');
  const { NATIONAL_DAYS } = await load('nationalDays');

  // SPECIAL_DAYS sits in a module full of browser imports: take the array literal alone.
  const literal = show('utils/islamicCalendar.ts').match(
    /export const SPECIAL_DAYS: SpecialDayInfo\[\] = (\[[\s\S]*?\n\]);/
  );
  if (!literal) throw new Error('SPECIAL_DAYS not found in islamicCalendar.ts');
  writeFileSync(join(dir, 'special.ts'), `export const SPECIAL_DAYS = ${literal[1]};\n`);
  const { SPECIAL_DAYS } = await load('special');

  const arabicMonths = show('components/calendar/calendarText.ts').match(
    /HIJRI_MONTHS_AR = (\[[\s\S]*?\]) as const/
  );
  if (!arabicMonths) throw new Error('HIJRI_MONTHS_AR not found in calendarText.ts');
  writeFileSync(join(dir, 'arabic.ts'), `export const AR = ${arabicMonths[1]};\n`);
  const { AR } = await load('arabic');

  const locale = (l) => JSON.parse(show(`locales/${l}/common.json`).replace(/^﻿/, ''));
  const en = locale('en');
  const bn = locale('bn');
  const pick = (get) => {
    const pair = { en: get(en), bn: get(bn) };
    if (!pair.en || !pair.bn) throw new Error('Missing website string');
    return pair;
  };
  const months = Array.from({ length: 12 }, (_, i) => pick((d) => d.hijriMonths[String(i)]));

  // Names only. Descriptions, guidance and references are left out until each is verified (owner, 2026-11-29).
  const special = Object.fromEntries(
    SPECIAL_DAYS.map((d) => [
      d.id,
      {
        name: pick((l) => l.specialDays[d.id].name),
        arabic: d.arabicName,
        badge: pick((l) => l.specialDays.typeBadge[d.type]),
      },
    ])
  );
  const strip = ({ date, monthDay, kind, en: e, bn: b, moon, dayAfterNight }) =>
    Object.fromEntries(
      Object.entries({ date, monthDay, kind, en: e, bn: b, moon, dayAfterNight }).filter(
        ([, v]) => v !== undefined
      )
    );
  const holidays = { BD: BD_HOLIDAY_YEARS.flatMap((y) => y.holidays.map(strip)) };
  // Where each country's holiday lists come from, and the country's name.
  const named = (locale, code) => new Intl.DisplayNames([locale], { type: 'region' }).of(code);
  const holidaySources = {
    BD: {
      country: { en: named('en', 'BD'), bn: named('bn', 'BD') },
      years: BD_HOLIDAY_YEARS.map((y) => ({
        year: y.year,
        titles: y.sources.map((x) => x.title),
      })),
    },
  };
  const national = {
    BD: BD_NATIONAL_DAYS.map(strip),
    ...Object.fromEntries(Object.entries(NATIONAL_DAYS).map(([c, v]) => [c, v.days.map(strip)])),
  };

  // Week start and weekend by country: the website's `defaultWeek`, run here because it reads locale data that
  // the phone's engine may not have. Only countries that differ from the default are listed.
  const weekOf = (c) => {
    const w = defaultWeek(c);
    return { weekStart: w.weekStart, weekend: [...w.weekend].sort() };
  };
  const base = weekOf(null);
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
  const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const weeks = Object.fromEntries(
    letters
      .flatMap((a) => letters.map((b) => a + b))
      .filter((c) => regions.of(c))
      .map((c) => [c, weekOf(c)])
      .filter(([, w]) => JSON.stringify(w) !== JSON.stringify(base))
  );

  const q = (v) => JSON.stringify(v);
  const head = `// GENERATED by scripts/gen-events-content.mjs from web ${ref} (${commit}). Do not edit by hand: change the
// website, then run \`npm run events:content\`.`;
  const data = `${head} Text is copied verbatim.
// Sources (web \`${SRC}\`): locales, \`utils/islamicCalendar.ts\`, \`components/calendar/calendarText.ts\`,
// \`data/calendar/bd.ts\`, \`data/calendar/nationalDays.ts\` (both hold the sources of their dates).

export interface BiText {
  en: string;
  bn: string;
}
export interface SpecialDayName {
  name: BiText;
  arabic: string;
  badge: BiText;
}
export interface Holiday extends BiText {
  date: string;
  /** \`optional\`: not a day off for everyone, never shown as a government holiday. */
  kind: 'general' | 'executive' | 'optional';
  /** Depends on the moon. */
  moon?: boolean;
  /** The holiday is the day after the night it is named for. */
  dayAfterNight?: boolean;
}
export interface NationalDay extends BiText {
  /** MM-DD, every year. */
  monthDay: string;
}

export const HIJRI_MONTHS: readonly BiText[] = ${q(months)};
export const HIJRI_MONTHS_AR: readonly string[] = ${q(AR)};
export const HIJRI_ERA: BiText = ${q(pick((d) => d.hijriMonths.ah))};
/** Always in Bangla, in either app language. */
export const BENGALI_MONTHS: readonly string[] = ${q(BENGALI_MONTHS)};
export const SPECIAL_DAY_NAMES = ${q(special)} satisfies Record<string, SpecialDayName>;
export type SpecialDayId = keyof typeof SPECIAL_DAY_NAMES;
export const HOLIDAYS: Readonly<Record<string, readonly Holiday[]>> = ${q(holidays)};
export const NATIONAL_DAYS: Readonly<Record<string, readonly NationalDay[]>> = ${q(national)};

export interface HolidayList {
  country: BiText;
  years: readonly { year: number; titles: readonly string[] }[];
}
export const HOLIDAY_LISTS: Readonly<Record<string, HolidayList>> = ${q(holidaySources)};

export interface Week {
  /** 0 = Sunday ... 6 = Saturday */
  weekStart: number;
  weekend: readonly number[];
}
/** The website's week for a country it knows nothing about. */
export const DEFAULT_WEEK: Week = ${q(base)};
export const WEEKS: Readonly<Record<string, Week>> = ${q(weeks)};
`;
  const out = 'src/features/events/content';
  writeFileSync(`${out}/data.ts`, data);
  execFileSync('npx', ['prettier', '--write', `${out}/data.ts`], { stdio: 'ignore' });
  process.stdout.write(`Wrote ${out}/data.ts from web ${ref} (${commit}).\n`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
