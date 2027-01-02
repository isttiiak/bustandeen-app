import { calendarDays, type HijriInputs, type MoonSightingRecord } from '@bustandeen/core';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import {
  HOLIDAYS,
  HOLIDAY_LISTS,
  NATIONAL_DAYS,
  SPECIAL_DAY_NAMES,
  type SpecialDayId,
} from '@/features/events/content/data';
import {
  calendarEventsOf,
  eventKind,
  eventsOf,
  hijriMonthOf,
  isSpecialOn,
  listedEventsOf,
  missingHolidayYears,
  monthDays,
  nextDayOf,
  stepMonth,
  upcoming,
  weekOf,
} from '@/features/events/data/source';
import { i18n } from '@/lib/i18n';
import { beadKind, beadPoint } from '@/features/events/logic/beads';
import { defaultLayers } from '@/features/events/logic/calendarPrefs';
import { withAnswers } from '@/features/hijri/logic/answers';
import { eventName, monthSpan, sourceLong, sourceShort } from '@/features/events/logic/text';

const UQ: HijriInputs = { manual: false, userOffset: 0, country: null, records: [] };
const record = (hijriYear: number, hijriMonth: number, startDate: string): MoonSightingRecord => ({
  id: `BD-${hijriYear}-${hijriMonth}`,
  country: 'BD',
  hijriYear,
  hijriMonth,
  startDate,
  effectiveFrom: startDate,
  offset: 0,
  note: 'fixture',
});
const bd = (...records: MoonSightingRecord[]) => calendarDays({ ...UQ, country: 'BD', records });
/** Plain Umm al-Qura. */
const dayOf = calendarDays(UQ);

const all = (country: string | null) => ({
  country,
  show: { islamic: true, holiday: true, national: true },
});
const at = (ymd: string) => ({ civil: ymd, islamic: ymd });
const names = (ymd: string, country: string | null) =>
  eventsOf(dayOf(ymd), all(country)).map((e) => (e.type === 'islamic' ? e.id : eventName(e, 'en')));

describe('real dates', () => {
  it('give the three dates of a day', () => {
    expect(dayOf('2026-11-29')).toMatchObject({
      hijri: { year: 1448, month: 6, day: 19 },
      bengali: { year: 1433, month: 8, day: 14 },
      weekday: 0,
    });
  });

  it("follow the country's announcement: Jumādā al-Ūlā 1448 in Bangladesh is 13 Oct to 11 Nov 2026", () => {
    const day = bd(record(1448, 5, '2026-10-13'));
    const m = monthDays(day, '2026-10-20', 'hijri');
    expect([m[0]!.ymd, m.at(-1)!.ymd, m.length]).toEqual(['2026-10-13', '2026-11-11', 30]);
    // Umm al-Qura began it a day earlier.
    expect(monthDays(dayOf, '2026-10-20', 'hijri')[0]!.ymd).toBe('2026-10-12');
  });

  it("follow the person's own adjustment, and so do the special days", () => {
    const own = (userOffset: number) => calendarDays({ ...UQ, manual: true, userOffset });
    const eid = (day: typeof dayOf) => nextDayOf(day, 'eid_fitr', '2027-02-01')!.ymd;
    expect(eid(dayOf)).toBe('2027-03-09');
    expect([-2, -1, 1, 2].map((n) => eid(own(n)))).toEqual([
      '2027-03-11',
      '2027-03-10',
      '2027-03-08',
      '2027-03-07',
    ]);
  });

  it('Kārtik 1433 is 17 Oct to 15 Nov 2026, whatever the Hijri setting', () => {
    expect(dayOf('2026-10-16').bengali).toEqual({ year: 1433, month: 6, day: 31 });
    expect(dayOf('2026-10-17').bengali).toEqual({ year: 1433, month: 7, day: 1 });
    expect(dayOf('2026-11-15').bengali).toEqual({ year: 1433, month: 7, day: 30 });
    expect(dayOf('2026-11-16').bengali).toEqual({ year: 1433, month: 8, day: 1 });
  });

  it('every special day the app names falls within a year', () => {
    const ids = Object.keys(SPECIAL_DAY_NAMES) as SpecialDayId[];
    expect(ids).toHaveLength(11);
    for (const id of ids) expect([id, nextDayOf(dayOf, id, '2026-12-01')]).not.toEqual([id, null]);
  });

  it('the odd nights from the 21st, and no fast named on a ḥarām day', () => {
    const nights = monthDays(dayOf, '2027-02-20', 'hijri')
      .filter((d) => isSpecialOn(d, 'laylat_qadr'))
      .map((d) => d.hijri.day);
    expect(nights).toEqual([21, 23, 25, 27, 29]);
    // 10 to 13 Dhul Ḥijjah 1447: 27 to 30 May 2026, the 28th a Thursday.
    const ids = ['2026-05-27', '2026-05-28', '2026-05-29', '2026-05-30'].map((d) => names(d, null));
    expect(ids).toEqual([['eid_adha'], [], ['friday'], []]);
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
    const rows = upcoming(dayOf, at('2026-11-29'), all('BD'));
    expect(rows[0]!.event.type).toBe('islamic');
    expect(rows[0]!.daysAway).toBeGreaterThan(30);
    expect(rows.slice(1).every((r) => r.event.type !== 'islamic' && r.daysAway <= 30)).toBe(true);
    expect(rows).toHaveLength(4);
  });

  it('does not reach further when an Islamic day is within 30 days', () => {
    const rows = upcoming(dayOf, at('2027-02-16'), all(null));
    expect(rows.every((r) => r.daysAway <= 30)).toBe(true);
    expect(rows.at(-1)!.event).toMatchObject({ id: 'eid_fitr' });
  });

  it('leaves out weekly and monthly days and lists the ten days once', () => {
    const ids = upcoming(dayOf, at('2026-05-10'), all(null)).map(
      (r) => (r.event as { id: string }).id
    );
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
      eventsOf(dayOf('2026-03-20'), f).map((e) => e.type);
    expect(kindsOn(only('islamic'))).toEqual(['islamic', 'islamic']);
    expect(kindsOn(only('holiday'))).toEqual(['holiday', 'holiday']);
    expect(kindsOn(only('national'))).toEqual([]);
  });
  it('does not look past 30 days for Islamic days when they are off', () => {
    const rows = upcoming(dayOf, at('2026-11-29'), only('national'));
    expect(rows.map((r) => r.daysAway)).toEqual([15]);
    expect(hijriMonthOf(dayOf, '2026-11-29', false).marked.size).toBe(0);
  });
});

describe('calendar months', () => {
  it('stop at the years the website shows: last year to next year', () => {
    const step = (anchor: string, kind: 'greg' | 'hijri', by: -1 | 1) =>
      stepMonth(dayOf, anchor, kind, by, '2026-11-29');
    expect(step('2026-11-29', 'greg', 1)).toBe('2026-12-01');
    expect(step('2027-12-31', 'greg', 1)).toBeNull();
    expect(step('2025-01-15', 'greg', -1)).toBeNull();
    // A Hijri month that overlaps the edge still counts, and the one after it does not.
    const edge = step('2027-12-01', 'hijri', 1)!;
    expect(edge <= '2027-12-31').toBe(true);
    expect(step(edge, 'hijri', 1)).toBeNull();
  });

  it('marks no weekly days, and lists no monthly ones', () => {
    const d = dayOf('2026-11-23'); // a Monday, and a White Day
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
    const jan = monthDays(dayOf, '2028-01-10', 'greg');
    expect(missingHolidayYears(jan, 'BD')).toEqual([2028]);
    expect(missingHolidayYears(jan, 'GB')).toEqual([]);
    expect(missingHolidayYears(monthDays(dayOf, '2026-06-01', 'greg'), 'BD')).toEqual([]);
    expect(missingHolidayYears(monthDays(dayOf, '2027-01-10', 'greg'), 'BD')).toEqual([]);
  });

  it("holds Bangladesh's 2027 list as the notification of 5 Nov 2026 gives it", () => {
    const list = HOLIDAYS.BD!.filter((h) => h.date.startsWith('2027-'));
    const dates = (kind: string) =>
      list.filter((h) => h.kind === kind).map((h) => `${h.date.slice(5)}${h.moon ? '*' : ''}`);
    expect(list).toHaveLength(30);
    // The same dates as the website's bd.test.ts. * = depends on the moon.
    expect(dates('general')).toEqual(
      (
        '02-21 03-05 03-10* 03-26 05-01 05-17* 05-20* 08-05 08-15* 08-25 10-10 11-07 ' +
        '12-16 12-25'
      ).split(' ')
    );
    expect(dates('executive')).toEqual(
      (
        '01-24* 03-07* 03-08* 03-09* 03-11* 03-12* 04-14 05-15* 05-16* 05-18* 05-19* 05-20* ' +
        '06-16* 10-09'
      ).split(' ')
    );
    // From the optional list, Shab-e-Meraj alone (owner, 3 January 2027).
    expect(dates('optional')).toEqual(['01-06*', '12-26*']);
    expect(HOLIDAY_LISTS.BD!.years.map((y) => y.year)).toEqual([2026, 2027]);
    expect(HOLIDAY_LISTS.BD!.years[1]!.titles).toEqual([
      'Ministry of Public Administration notification, 5 Nov 2026',
    ]);
  });

  it('shows the 2027 holidays on their days, in Bangladesh only', () => {
    const holidays = (ymd: string, country = 'BD') =>
      eventsOf(dayOf(ymd), all(country)).flatMap((e) =>
        e.type === 'holiday' ? [eventName(e, 'en')] : []
      );
    expect(holidays('2027-03-10')).toEqual(['Eid al-Fitr']);
    expect(holidays('2027-05-20')).toEqual(['Eid al-Adha holiday', 'Buddha Purnima']);
    expect(holidays('2027-11-07')).toEqual(['National Revolution and Solidarity Day']);
    // Chaitra Sankranti is a holiday in three hill districts only.
    expect(holidays('2027-04-13')).toEqual([]);
    expect(holidays('2027-05-20', 'GB')).toEqual([]);
  });

  it('keeps an optional holiday apart from the government holidays', () => {
    const kinds = (ymd: string, country = 'BD') =>
      eventsOf(dayOf(ymd), all(country)).map((e) => eventKind(e));
    expect(kinds('2027-01-06')).toEqual(['optional']);
    expect(kinds('2027-12-26')).toEqual(['optional']);
    expect(kinds('2027-01-06', 'GB')).toEqual([]);
    expect(kinds('2027-03-10')).toContain('holiday');
  });

  it('writes the months another calendar spans', () => {
    const june = monthDays(dayOf, '2026-06-26', 'greg');
    expect(monthSpan(june, 'hijri', 'en')).toBe('Dhul Ḥijjah 1447 - Muharram 1448 AH');
    expect(monthSpan(june, 'bn', 'en')).toBe('জ্যৈষ্ঠ - আষাঢ় ১৪৩৩ বঙ্গাব্দ');
  });
});

describe('where a Hijri date comes from', () => {
  const t = i18n.t.bind(i18n);
  const day = bd(record(1448, 5, '2026-10-13'));
  const own = calendarDays({ ...UQ, manual: true, userOffset: 1 });
  beforeAll(async () => void (await i18n.changeLanguage('en')));

  it('announced for its month, expected after it, own adjustment, or Umm al-Qura', () => {
    expect(sourceLong(day('2026-10-20'), t, 'en')).toBe(
      'Jumādā al-Ūlā 1448 began on 13 Oct in Bangladesh, as announced.'
    );
    expect(sourceLong(day('2026-12-20'), t, 'en')).toMatch(
      /^Rajab 1448 is expected: Umm al-Qura, shifted like Bangladesh's last announcement/
    );
    expect(sourceLong(own('2026-12-20'), t, 'en')).toBe('Umm al-Qura with your own adjustment.');
    expect(sourceLong(dayOf('2026-12-20'), t, 'en')).toMatch(/^Umm al-Qura calendar\. No announce/);
  });
  it("the person's own answer is not called an announcement", () => {
    const answered = calendarDays(
      withAnswers({ ...UQ, country: 'GB' }, [
        { country: 'GB', year: 1448, month: 9, start: '2027-02-09' },
      ])
    );
    const said = (ymd: string) => {
      const d = answered(ymd);
      return [sourceShort(d, 'GB', t, 'en'), sourceLong(d, t, 'en')];
    };
    expect(said('2027-02-20')).toEqual([
      'By your answer',
      'Ramaḍān 1448 from 9 Feb, by your answer.',
    ]);
    expect(said('2027-03-20')[1]).toMatch(/^Shawwāl 1448 is expected, worked out from your last/);
  });
  it('in short, for the arch', () => {
    expect(sourceShort(day('2026-10-20'), 'BD', t, 'en')).toBe('Announced in Bangladesh');
    // Rajab: only Jumādā al-Ūlā was announced (owner, 2026-12-24).
    expect(sourceShort(day('2026-12-20'), 'BD', t, 'en')).toBe('Expected in Bangladesh');
    expect(sourceShort(day('2026-10-12'), 'BD', t, 'en')).not.toMatch(/^Announced/);
    expect(sourceShort(own('2026-10-20'), 'BD', t, 'en')).toBe('Your adjustment');
    expect(sourceShort(dayOf('2026-10-20'), 'BD', t, 'en')).toBe('Umm al-Qura calendar');
  });
  it('a 30th is expected until the next month is announced', () => {
    const the30th = '2026-11-11';
    const said = (d: ReturnType<typeof day>) => [
      d.hijri.day,
      sourceShort(d, 'BD', t, 'en'),
      sourceLong(d, t, 'en'),
    ];
    const announced = 'Jumādā al-Ūlā 1448 began on 13 Oct in Bangladesh, as announced.';
    expect(said(day('2026-11-10'))).toEqual([29, 'Announced in Bangladesh', announced]);
    expect(said(day(the30th))).toEqual([
      30,
      'Expected in Bangladesh',
      'This day is expected: Jumādā al-Ūlā 1448 may also end on the 29th. It can change when the next month is announced.',
    ]);
    const next = bd(record(1448, 5, '2026-10-13'), record(1448, 6, '2026-11-12'));
    expect(said(next(the30th))).toEqual([30, 'Announced in Bangladesh', announced]);
  });
});

describe('month beads', () => {
  it('mark monthly and yearly days only', () => {
    const m = hijriMonthOf(dayOf, '2026-11-29');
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
