import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { NATIONAL_DAYS, SPECIAL_DAY_NAMES } from '@/features/events/content/data';
import { SAMPLE_FROM, SAMPLE_ROWS } from '@/features/events/content/sampleDays';
import {
  calendarEventsOf,
  dayOf,
  daysBetween,
  eventsOf,
  hijriMonthOf,
  listedEventsOf,
  missingHolidayYears,
  monthDays,
  stepMonth,
  upcoming,
  weekOf,
  type GridKind,
} from '@/features/events/data/source';
import { beadKind, beadPoint } from '@/features/events/logic/beads';
import { defaultLayers } from '@/features/events/logic/calendarPrefs';
import { eventName, monthSpan } from '@/features/events/logic/text';

import expected from './fixtures/calendar-months.json';

const all = (country: string | null) => ({
  country,
  show: { islamic: true, holiday: true, national: true },
});
const at = (ymd: string) => ({ civil: ymd, islamic: ymd });
const names = (ymd: string, country: string | null) =>
  eventsOf(dayOf(ymd)!, all(country)).map((e) =>
    e.type === 'islamic' ? e.id : eventName(e, 'en')
  );

describe('sample days (made by the website code)', () => {
  it('cover whole years without a gap', () => {
    expect(SAMPLE_ROWS).toHaveLength(daysBetween(SAMPLE_FROM, '2029-01-31') + 1);
    expect(dayOf('2024-11-30')).toBeNull();
    expect(dayOf('2029-02-01')).toBeNull();
    expect(dayOf(SAMPLE_FROM)).not.toBeNull();
  });

  it('give the three dates of a day', () => {
    expect(dayOf('2026-11-29')).toMatchObject({
      hijri: { year: 1448, month: 6, day: 19 },
      bengali: { year: 1433, month: 8, day: 14 },
      islamic: [],
    });
  });

  it('name every special day they use', () => {
    const ids = new Set(
      SAMPLE_ROWS.flatMap((r) => (r.split('|')[2] ?? '').split(','))
        .filter(Boolean)
        .map((id) => id.replace(/[~*]/g, ''))
    );
    expect(ids.size).toBe(11);
    for (const id of ids) expect(Object.keys(SPECIAL_DAY_NAMES)).toContain(id);
  });
});

describe('events of a day', () => {
  it('lists yearly, then weekly, then holidays, as the website does', () => {
    expect(names('2026-03-20', 'BD')).toEqual([
      'eid_fitr',
      'friday',
      'Eid al-Fitr holiday',
      'Jumatul Bidaa',
    ]);
  });

  it('has no holidays or national days without a country', () => {
    expect(names('2026-12-16', 'BD')).toEqual(['Victory Day']);
    expect(names('2026-12-16', null)).toEqual([]);
  });

  it('keeps national days for countries without a holiday list', () => {
    expect(Object.keys(NATIONAL_DAYS).length).toBeGreaterThan(20);
    expect(names('2026-08-14', 'PK')).toContain('Independence Day');
  });
});

describe('coming up', () => {
  it('puts Islamic days first and reaches past 30 days for the next one', () => {
    const rows = upcoming(at('2026-11-29'), all('BD'));
    expect(rows[0]!.event.type).toBe('islamic');
    expect(rows[0]!.daysAway).toBeGreaterThan(30);
    expect(rows.slice(1).every((r) => r.event.type !== 'islamic' && r.daysAway <= 30)).toBe(true);
    expect(rows).toHaveLength(4);
  });

  it('does not reach further when an Islamic day is within 30 days', () => {
    const rows = upcoming(at('2027-02-16'), all(null));
    expect(rows.every((r) => r.daysAway <= 30)).toBe(true);
    expect(rows.at(-1)!.event).toMatchObject({ id: 'eid_fitr' });
  });

  it('leaves out weekly and monthly days and lists the ten days once', () => {
    const ids = upcoming(at('2026-05-10'), all(null)).map((r) => (r.event as { id: string }).id);
    expect(ids.filter((i) => ['friday', 'fast_mon_thu', 'ayyam_al_bid'].includes(i))).toEqual([]);
    expect(ids.filter((i) => i === 'dhul_hijjah_first10')).toHaveLength(1);
  });
});

describe('what is shown', () => {
  const only = (type: 'islamic' | 'holiday' | 'national') => ({
    country: 'BD',
    show: { islamic: false, holiday: false, national: false, [type]: true },
  });
  it('keeps one kind of day', () => {
    const kindsOn = (f: ReturnType<typeof only>) =>
      eventsOf(dayOf('2026-03-20')!, f).map((e) => e.type);
    expect(kindsOn(only('islamic'))).toEqual(['islamic', 'islamic']);
    expect(kindsOn(only('holiday'))).toEqual(['holiday', 'holiday']);
    expect(kindsOn(only('national'))).toEqual([]);
  });
  it('does not look past 30 days for Islamic days when they are off', () => {
    const rows = upcoming(at('2026-11-29'), only('national'));
    expect(rows.map((r) => r.daysAway)).toEqual([15]);
    expect(hijriMonthOf(dayOf('2026-11-29')!, false).marked.size).toBe(0);
  });
});

describe('calendar months', () => {
  it.each(expected.map((e) => [e.anchor, e.kind as GridKind, e] as const))(
    '%s (%s) matches the website code',
    (anchor, kind, e) => {
      const days = monthDays(anchor, kind);
      expect([days[0]!.ymd, days.at(-1)!.ymd]).toEqual([e.first, e.last]);
      expect(stepMonth(anchor, kind, -1, '2026-11-29')).toBe(e.prevInWindow ? e.prev : null);
      expect(stepMonth(anchor, kind, 1, '2026-11-29')).toBe(e.nextInWindow ? e.next : null);
    }
  );

  it('marks no weekly days, and lists no monthly ones', () => {
    const d = dayOf('2026-11-23')!; // a Monday, and a White Day
    const ids = (list: ReturnType<typeof eventsOf>) =>
      list.map((e) => (e.type === 'islamic' ? e.id : e.type));
    expect(ids(eventsOf(d, all(null)))).toEqual(['ayyam_al_bid', 'fast_mon_thu']);
    expect(ids(calendarEventsOf(d, all(null)))).toEqual(['ayyam_al_bid']);
    expect(ids(listedEventsOf(d, all(null)))).toEqual([]);
  });

  it('uses the website week of each country', () => {
    expect(weekOf('BD')).toEqual({ weekStart: 6, weekend: [5, 6] });
    expect(weekOf('GB').weekStart).toBe(1);
    expect(weekOf('SA').weekend).toEqual([5, 6]);
    expect(weekOf(null)).toEqual({ weekStart: 0, weekend: [0, 6] });
  });

  it('says which years have no holiday list, only where lists exist', () => {
    const jan = monthDays('2027-01-10', 'greg');
    expect(missingHolidayYears(jan, 'BD')).toEqual([2027]);
    expect(missingHolidayYears(jan, 'GB')).toEqual([]);
    expect(missingHolidayYears(monthDays('2026-06-01', 'greg'), 'BD')).toEqual([]);
  });

  it('writes the months another calendar spans', () => {
    const june = monthDays('2026-06-26', 'greg');
    expect(monthSpan(june, 'hijri', 'en')).toBe('Dhul Ḥijjah 1447 - Muharram 1448 AH');
    expect(monthSpan(june, 'bn', 'en')).toBe('জ্যৈষ্ঠ - আষাঢ় ১৪৩৩ বঙ্গাব্দ');
  });
});

describe('month beads', () => {
  it('mark monthly and yearly days only', () => {
    const m = hijriMonthOf(dayOf('2026-11-29')!);
    expect(m.length).toBe(29);
    expect([...m.marked]).toEqual([13, 14, 15]);
  });

  it('never promise a 30th day', () => {
    expect(beadKind(30, 19)).toBe('maybe');
    expect(beadKind(30, 30)).toBe('today');
    expect(beadKind(18, 19)).toBe('past');
    expect(beadKind(20, 19)).toBe('ahead');
  });

  it('run from the start side to the end side and mirror in RTL', () => {
    expect(beadPoint(1, 100, 100, 80).x).toBeLessThan(beadPoint(30, 100, 100, 80).x);
    expect(beadPoint(1, 100, 100, 80, true).x).toBeCloseTo(beadPoint(30, 100, 100, 80).x);
  });
});

it('shows Bengali only in Bangladesh or in Bangla', () => {
  expect(defaultLayers('GB', 'en')).toEqual(['greg', 'hijri']);
  expect(defaultLayers(null, 'en')).toEqual(['greg', 'hijri']);
  expect(defaultLayers('BD', 'en')).toContain('bn');
  expect(defaultLayers('GB', 'bn')).toContain('bn');
});

it('the feature computes no Hijri date of its own', () => {
  const root = join(__dirname, '../features/events');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : [p];
    });
  for (const f of files(root))
    expect(readFileSync(f, 'utf8')).not.toMatch(/ca-islamic|umalqura['"]/);
});
