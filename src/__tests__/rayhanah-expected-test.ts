import type { RamadanWindow } from '@bustandeen/core';

import { FORGOTTEN, pastBody, spanProblem, startAnswered } from '@/features/rayhanah/logic/answers';
import { calendarMarks, cycleDay, monthRange } from '@/features/rayhanah/logic/calendar';
import { expectedPeriod, ramadanPlan } from '@/features/rayhanah/logic/expected';
import type { CycleLog, CycleRecord } from '@/features/rayhanah/types';
import { addDays } from '@/lib/days';

// Expected dates and what Ramadan they touch; and what must be answered before a day is saved (P8-05, P8-09).

const log = (
  startDate: string,
  endDate: string | null,
  over: Partial<CycleLog> = {}
): CycleLog => ({
  id: startDate,
  type: 'hayd',
  startDate,
  endDate,
  startMark: null,
  endMark: null,
  lastExcusedDay: null,
  waiting: false,
  ...over,
});
const record = (over: Partial<CycleRecord> = {}): CycleRecord => ({
  prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 2 },
  active: null,
  school: 'hanafi',
  schoolChosen: true,
  pregnancy: null,
  avgPeriodDays: 7,
  logs: [log('2027-01-17', '2027-01-23'), log('2026-12-20', '2026-12-26')],
  ...over,
});
// Ramadan of 30 days from 8 February.
const ramadan = (over: Partial<RamadanWindow> = {}) =>
  ({
    active: false,
    daysUntil: 4,
    days: Array.from({ length: 30 }, (_, i) => ({
      date: addDays('2027-02-08', i),
      dayNumber: i + 1,
    })),
    ...over,
  }) as unknown as RamadanWindow;
const plan = (r: CycleRecord, today: string, w = ramadan(), days = 7) =>
  ramadanPlan(expectedPeriod(r, today), days, w);

describe('the next period', () => {
  it('counts the days until it, and past it', () => {
    expect(expectedPeriod(record(), '2027-02-04')).toMatchObject({ inDays: 10, own: true });
    expect(expectedPeriod(record(), '2027-02-17')?.inDays).toBe(-3);
  });

  it('after a birth it says nothing: the last period was before the pregnancy (B2)', () => {
    const r = record({
      prediction: { nextStart: '2026-03-10', cycleDays: 28, basedOn: 2 },
      logs: [log('2026-12-01', '2027-01-05', { type: 'nifas' }), log('2026-02-10', '2026-02-16')],
    });
    expect(expectedPeriod(r, '2027-02-04')).toBeNull();
  });

  it('nothing once a whole cycle has passed, on her days, expecting, or without a period', () => {
    expect(expectedPeriod(record(), '2027-03-14')).not.toBeNull();
    expect(expectedPeriod(record(), '2027-03-15')).toBeNull();
    expect(expectedPeriod(record({ pregnancy: { dueDate: null } }), '2027-02-04')).toBeNull();
    expect(expectedPeriod(record({ prediction: null }), '2027-02-04')).toBeNull();
    expect(expectedPeriod(record({ logs: [] }), '2027-02-04')).toBeNull();
  });

  it('with one period it is marked as not her own rhythm (B2)', () => {
    const r = record({ prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 0 } });
    expect(expectedPeriod(r, '2027-02-04')?.own).toBe(false);
  });
});

describe('planning Ramadan', () => {
  it('names the fasts it may take', () => {
    expect(plan(record(), '2027-02-04')).toEqual({
      spans: [{ from: '2027-02-14', to: '2027-02-20', firstFast: 7, lastFast: 13 }],
      fasts: 7,
    });
  });

  it('cuts a period at both edges of the month, and counts two', () => {
    const r = record({ prediction: { nextStart: '2027-02-05', cycleDays: 28, basedOn: 2 } });
    expect(plan(r, '2027-02-04')).toEqual({
      spans: [
        { from: '2027-02-08', to: '2027-02-11', firstFast: 1, lastFast: 4 },
        { from: '2027-03-05', to: '2027-03-09', firstFast: 26, lastFast: 30 },
      ],
      fasts: 9,
    });
  });

  it('says so when none falls in it', () => {
    const r = record({ prediction: { nextStart: '2027-03-10', cycleDays: 28, basedOn: 2 } });
    expect(plan(r, '2027-02-04')).toEqual({ spans: [], fasts: 0 });
  });

  it('while it runs: nothing is said when none is left, also not that there was none', () => {
    const r = record({
      prediction: { nextStart: '2027-03-10', cycleDays: 28, basedOn: 2 },
      logs: [log('2027-02-10', '2027-02-16')],
    });
    expect(plan(r, '2027-02-20', ramadan({ active: true, daysUntil: 0 }))).toBeNull();
  });

  it('a 30th that may still be Eid is not counted as a fast', () => {
    const r = record({ prediction: { nextStart: '2027-03-07', cycleDays: 28, basedOn: 2 } });
    const w = { ...ramadan(), possible30: '2027-03-09' };
    expect(plan(r, '2027-02-04', w)).toEqual({
      spans: [{ from: '2027-03-07', to: '2027-03-08', firstFast: 28, lastFast: 29 }],
      fasts: 2,
    });
  });

  it('is left out when Ramadan is far, and once the estimate has passed', () => {
    expect(plan(record(), '2027-02-04', ramadan({ daysUntil: 61 }))).toBeNull();
    expect(plan(record(), '2027-02-15', ramadan({ active: true, daysUntil: 0 }))).toBeNull();
  });
});

describe('what must be answered', () => {
  it.each([
    ['hanafi', { slot: 'dhuhr' }, false],
    ['hanafi', { slot: 'dhuhr', prayed: false }, true],
    ['majority', { slot: 'dhuhr', prayed: false }, false],
    ['majority', { slot: 'dhuhr', prayed: false, enough: true }, true],
    ['majority', { slot: 'dhuhr', prayed: true }, true],
    ['majority', { slot: 'morning' }, true],
  ] as const)('%s %o: %s', (school, mark, ok) => expect(startAnswered(school, mark)).toBe(ok));

  it('a forgotten time is sent as no answer, never as a guess', () => {
    const p = {
      type: 'hayd' as const,
      startDate: '2026-11-20',
      endDate: '2026-11-25',
      start: FORGOTTEN,
      end: { slot: 'asr' as const, enough: false },
    } as const;
    expect(pastBody(p, 'hanafi', '2027-02-04', null)).toEqual({
      startDate: '2026-11-20',
      endDate: '2026-11-25',
      type: 'hayd',
      today: '2027-02-04',
      endMark: { slot: 'asr', enough: false },
    });
    expect(pastBody({ ...p, start: null }, 'hanafi', '2027-02-04', null)).toBeNull();
  });

  it('a past period ended before today, as the server demands', () => {
    const p = {
      type: 'hayd' as const,
      startDate: '2027-01-30',
      start: FORGOTTEN,
      end: FORGOTTEN,
    } as const;
    expect(pastBody({ ...p, endDate: '2027-02-04' }, 'hanafi', '2027-02-04', null)).toBeNull();
    expect(pastBody({ ...p, endDate: '2027-02-03' }, 'hanafi', '2027-02-04', null)).not.toBeNull();
  });

  it('dates the server would refuse are named before they are sent', () => {
    const { logs } = record();
    const today = '2027-02-04';
    expect(spanProblem(logs, '2027-01-23', '2027-01-28', today)).toBe('overlap');
    expect(spanProblem(logs, '2027-01-24', '2027-01-28', today)).toBeNull();
    expect(spanProblem(logs, '2027-01-24', '2027-01-20', today)).toBe('order');
    expect(spanProblem([], '2026-10-01', '2026-11-30', today)).toBe('long');
    // Opened again, it runs until today; the period itself is no clash.
    expect(spanProblem(logs, '2027-01-17', null, today, logs[0])).toBeNull();
    expect(spanProblem(logs, '2026-12-20', null, today, logs[1])).toBe('overlap');
  });
});

describe('the month calendar', () => {
  const marksOf = (r: CycleRecord, today: string, fertile = true) =>
    calendarMarks(r, expectedPeriod(r, today), fertile, today);
  const days = (m: Map<string, string>, kind: string) =>
    [...m]
      .filter(([, k]) => k === kind)
      .map(([d]) => d)
      .sort();

  it('marks noted days, three expected periods, and the fertile days before each', () => {
    const m = marksOf(record(), '2027-02-04');
    expect(days(m, 'hayd')).toHaveLength(14);
    expect(days(m, 'expected')).toHaveLength(21);
    expect(days(m, 'expected')[0]).toBe('2027-02-14');
    expect(days(m, 'ovulation')).toEqual(['2027-01-31', '2027-02-28', '2027-03-28']);
    expect(days(m, 'fertile').slice(0, 4)).toEqual([
      '2027-01-29',
      '2027-01-30',
      '2027-02-01',
      '2027-02-02',
    ]);
    expect(monthRange(record(), m, '2027-02-04')).toEqual({ first: '2026-12', last: '2027-04' });
  });
  it.each([
    ['she did not ask', record(), '2027-02-04', false, 21],
    [
      'the 28 days are assumed',
      record({ prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 0 } }),
      '2027-02-04',
      true,
      21,
    ],
    ['the expected day has passed', record(), '2027-02-15', true, 0],
    ['she is expecting', record({ pregnancy: { dueDate: null } }), '2027-02-04', true, 0],
    [
      'the last was a birth',
      record({ logs: [log('2027-01-01', '2027-01-30', { type: 'nifas' })] }),
      '2027-02-04',
      true,
      0,
    ],
  ])('no fertile days when %s', (_, r, today, fertile, expected) => {
    const m = marksOf(r, today, fertile);
    expect(days(m, 'fertile')).toEqual([]);
    expect(days(m, 'ovulation')).toEqual([]);
    expect(days(m, 'expected')).toHaveLength(expected);
  });
  it('a noted day wins over an estimate', () => {
    const short = record({ prediction: { nextStart: '2027-02-05', cycleDays: 19, basedOn: 2 } });
    expect(marksOf(short, '2027-02-04').get('2027-01-22')).toBe('hayd');
  });
  it('a running period is marked to today only', () => {
    const r = record({ prediction: null, logs: [log('2027-02-14', null)] });
    expect(days(marksOf(r, '2027-02-16'), 'hayd')).toEqual([
      '2027-02-14',
      '2027-02-15',
      '2027-02-16',
    ]);
  });
  it('the day of the cycle counts from the last start, never ahead', () => {
    const r = record();
    expect(cycleDay(r, '2027-01-17', '2027-02-04')).toBe(1);
    expect(cycleDay(r, '2027-02-04', '2027-02-04')).toBe(19);
    expect(cycleDay(r, '2027-02-05', '2027-02-04')).toBeNull();
    expect(cycleDay(r, '2026-12-19', '2027-02-04')).toBeNull();
    expect(cycleDay(r, '2027-03-18', '2027-04-01')).toBeNull();
  });
});
