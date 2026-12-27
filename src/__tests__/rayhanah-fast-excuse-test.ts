import { readExcuse } from '@/features/rayhanah/api/excused';
import { isFastExcused, restsFromFast, runningExcuses } from '@/features/rayhanah/logic/fastExcuse';
import { isPersistable, MEMORY_ONLY_DOMAINS, ownedKey } from '@/lib/query';

// P7-04: the fast dates her days excuse (web `useRamadanPage.ts` `isExcused`). Only day spans are kept from her
// summary, and the cache that holds it is never written to the phone.

const summary = (over: Record<string, unknown> = {}) => ({
  ok: true,
  active: null,
  partialDays: [],
  excusedDays: [{ date: '2027-02-10', excused: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] }],
  logs: [
    {
      _id: 'a',
      type: 'hayd',
      startDate: '2027-02-10',
      endDate: '2027-02-15',
      startMark: { prayer: 'dhuhr' },
      endMark: null,
    },
  ],
  ...over,
});

describe('readExcuse keeps her episodes as day spans only', () => {
  it('start and end, no type, marks or ids', () => {
    const r = readExcuse(summary());
    expect(r.intervals).toEqual([{ start: '2027-02-10', end: '2027-02-15' }]);
    expect(r.active).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/hayd|startMark|"_id"|note|flow/);
  });

  it('a running episode has no end; malformed rows are dropped', () => {
    const r = readExcuse(
      summary({
        active: { startDate: '2027-02-20' },
        logs: [
          { startDate: '2027-02-20', endDate: null },
          { startDate: 'yesterday', endDate: null },
          null,
        ],
      })
    );
    expect(r.intervals).toEqual([{ start: '2027-02-20', end: null }]);
    expect(r.active).toBe(true);
    expect(r.activeStart).toBe('2027-02-20');
  });

  it('an old server with no logs gives no spans', () => {
    expect(readExcuse({ active: null, partialDays: [] }).intervals).toEqual([]);
  });
});

describe('isFastExcused', () => {
  it('a finished episode excuses its days, first and last included, and nothing outside', () => {
    const e = readExcuse(summary());
    for (const d of ['2027-02-10', '2027-02-12', '2027-02-15'])
      expect(isFastExcused(e, d, '2027-03-01')).toBe(true);
    for (const d of ['2027-02-09', '2027-02-16'])
      expect(isFastExcused(e, d, '2027-03-01')).toBe(false);
  });

  it('a running episode runs to today, not past it', () => {
    const e = readExcuse(
      summary({
        active: { startDate: '2027-02-20' },
        logs: [{ startDate: '2027-02-20', endDate: null }],
      })
    );
    expect(isFastExcused(e, '2027-02-20', '2027-02-23')).toBe(true);
    expect(isFastExcused(e, '2027-02-23', '2027-02-23')).toBe(true);
    expect(isFastExcused(e, '2027-02-24', '2027-02-23')).toBe(false);
  });

  it('an open episode that is not running counts its first day only (as the website)', () => {
    const e = readExcuse(summary({ logs: [{ startDate: '2027-02-20', endDate: null }] }));
    expect(isFastExcused(e, '2027-02-20', '2027-02-23')).toBe(true);
    expect(isFastExcused(e, '2027-02-21', '2027-02-23')).toBe(false);
  });

  it('no summary (a brother, or not read yet) excuses nothing', () => {
    expect(isFastExcused(undefined, '2027-02-20', '2027-02-20')).toBe(false);
  });
});

describe('her last excused day and the day it began (web `rayhanahState.test.ts`)', () => {
  const START = '2027-02-10';
  const running = (over: Record<string, unknown> = {}, active: Record<string, unknown> = {}) =>
    readExcuse(
      summary({
        active: { startDate: START, beyondMax: false, lastExcusedDay: null, ...active },
        logs: [{ startDate: START, endDate: null }],
        fastEpisodes: [{ from: START, to: null }],
        ...over,
      })
    );

  it('opens the days after her last excused day, and only those', () => {
    const e = running(
      { fastEpisodes: [{ from: START, to: '2027-02-19' }] },
      { beyondMax: true, lastExcusedDay: '2027-02-19' }
    );
    expect(
      ['2027-02-09', START, '2027-02-19', '2027-02-20'].map((d) => runningExcuses(e, d))
    ).toEqual([false, true, true, false]);
    expect(restsFromFast(e, '2027-02-19')).toBe(true);
    expect(restsFromFast(e, '2027-02-20')).toBe(false);
    expect(isFastExcused(e, '2027-02-20', '2027-02-22')).toBe(false);
    expect(e.asksLastDay).toBe(false);
  });

  it('the fast of the day it began after Maghrib stays hers', () => {
    const e = running({ fastEpisodes: [{ from: '2027-02-11', to: null }] });
    expect(runningExcuses(e, START)).toBe(true);
    expect(restsFromFast(e, START)).toBe(false);
    expect(isFastExcused(e, START, '2027-02-12')).toBe(false);
    expect(restsFromFast(e, '2027-02-11')).toBe(true);
    // Tomorrow too, while it goes on.
    expect(restsFromFast(e, '2027-02-14')).toBe(true);
  });

  it('asks past the longest days only until she chose, and never for an older server', () => {
    expect(running({}, { beyondMax: true }).asksLastDay).toBe(true);
    expect(running().asksLastDay).toBe(false);
    expect(running({}, { beyondMax: true, lastExcusedDay: undefined }).asksLastDay).toBe(false);
  });

  it('malformed rows of the list are dropped, never read as a period with no end', () => {
    const e = running({ fastEpisodes: [{ from: START, to: 'soon' }, { from: 1, to: null }, null] });
    expect(e.fastEpisodes).toEqual([]);
  });
});

describe('her summary stays in memory', () => {
  it('the cycle domain is never persisted; fasting is', () => {
    expect(MEMORY_ONLY_DOMAINS).toContain('cycle');
    expect(isPersistable(ownedKey('u', 'cycle', 'excuse', '2027-02-20'), false)).toBe(false);
    expect(isPersistable(ownedKey('u', 'fasting', 'log', '2027-02-20'), false)).toBe(true);
  });
});
