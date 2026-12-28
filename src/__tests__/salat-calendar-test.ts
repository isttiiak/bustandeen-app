import { getUserTimezoneOffset, loadZoneLookup, setDayStartModeLocal } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import { fetchSalatAnalytics } from '@/features/salat/api/salat';
import {
  beforeCounting,
  canOpenDay,
  chipsShown,
  countsByDate,
  dayDot,
  missedDays,
  monthCells,
  shiftMonth,
} from '@/features/salat/logic/calendar';
import { rowKind } from '@/features/salat/logic/display';
import { confirmGroups, isPastDay, waitingFrom } from '@/features/salat/logic/status';
import { api } from '@/lib/api';

// P4-11: the week strip, month calendar, quick-mark dates and confirm days (web `SalatWeekStrip`,
// `SalatMonthCalendar`, `MissedDayChips`, `SalatConfirmDays`, `useSalatTrackerState` `readsMissed`, v5.203.1).

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const request = api.request as jest.Mock;

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const dhakaAt = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 21, h - 6, m));

beforeEach(async () => {
  request.mockReset();
  setDayStartModeLocal('fajr');
  savePlace(DHAKA);
  await loadZoneLookup();
});
afterAll(() => clearPlace());

describe('the analytics read', () => {
  it('sends days, the salat window of send time and the place offset', async () => {
    request.mockResolvedValue({ ok: true, last7Days: [], calendarData: [] });
    await fetchSalatAnalytics('A', 7, dhakaAt(16));
    expect(request).toHaveBeenCalledWith('/salat/analytics', {
      query: {
        days: '7',
        today: '2026-12-21',
        begun: '3',
        timezoneOffset: String(getUserTimezoneOffset()),
      },
      asUid: 'A',
    });
  });

  it('before Fajr the window still ends on last evening, and that day is not yet over', async () => {
    request.mockResolvedValue({ last7Days: [], calendarData: [] });
    await fetchSalatAnalytics('A', 7, dhakaAt(3));
    const query = (request.mock.calls[0] as [string, { query: Record<string, string> }])[1].query;
    expect(query).toMatchObject({ days: '7', today: '2026-12-20' });
  });
});

describe('dots and the month grid', () => {
  it('the dot follows the web: 5, 3 or more, 1 or more, none', () => {
    expect([5, 4, 3, 2, 1, 0].map(dayDot)).toEqual([
      'data-good',
      'data-mid',
      'data-mid',
      'data-low',
      'data-low',
      'data-none',
    ]);
  });

  it('a month starts on its weekday, Sunday first, and has its days', () => {
    const dec = monthCells('2026-12'); // 1 December 2026 is a Tuesday
    expect(dec.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(dec.filter(Boolean)).toHaveLength(31);
    expect(monthCells('2026-02').filter(Boolean)).toHaveLength(28);
    expect(monthCells('2026-11')[0]).toBe('2026-11-01'); // a Sunday
  });

  it('months move across a year', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('no day after today or before the salat start opens', () => {
    expect(canOpenDay('2026-12-21', '2026-12-21', null)).toBe(true);
    expect(canOpenDay('2026-12-22', '2026-12-21', null)).toBe(false);
    expect(canOpenDay('2026-12-01', '2026-12-21', '2026-12-05')).toBe(false);
    expect(canOpenDay('2026-12-05', '2026-12-21', '2026-12-05')).toBe(true);
  });
});

it('an empty day before counting began has no missed dot; a day with prayers keeps its own', () => {
  expect(beforeCounting('2026-12-17', 0, '2026-12-18')).toBe(true);
  expect(beforeCounting('2026-12-18', 0, '2026-12-18')).toBe(false);
  expect(beforeCounting('2026-12-17', 2, '2026-12-18')).toBe(false);
  expect(beforeCounting('2026-12-17', 0, null)).toBe(true);
});

describe('quick-mark kaza dates', () => {
  const SINCE = '2026-12-01';
  const counts = countsByDate([
    { date: '2026-12-17', completed: 5, total: 5 },
    { date: '2026-12-18', completed: 2, total: 5 },
    { date: '2026-12-19', completed: 0, total: 5 },
    { date: '2026-12-20', completed: 4, total: 5 },
    { date: '2026-12-21', completed: 1, total: 5 },
  ]);

  it('days before the open one with a gap, newest first; an open day is never listed', () => {
    const none = { whole: new Set<string>(), known: true };
    expect(missedDays(counts, '2026-12-21', none, null, SINCE)).toEqual([
      '2026-12-20',
      '2026-12-19',
      '2026-12-18',
    ]);
    expect(missedDays(counts, '2026-12-20', none, null, SINCE)).toEqual([
      '2026-12-19',
      '2026-12-18',
    ]);
  });

  it('an excused day is not owed, and no day is offered before hers are known', () => {
    const whole = new Set(['2026-12-19']);
    expect(missedDays(counts, '2026-12-21', { whole, known: true }, null, SINCE)).toEqual([
      '2026-12-20',
      '2026-12-18',
    ]);
    expect(missedDays(counts, '2026-12-21', { whole: new Set(), known: false })).toEqual([]);
  });

  it('a day that waits for an auto-mark check-in is not offered; the days before it are', () => {
    const none = { whole: new Set<string>(), known: true };
    expect(missedDays(counts, '2026-12-21', none, '2026-12-19', SINCE)).toEqual(['2026-12-18']);
    expect(missedDays(counts, '2026-12-21', none, null, SINCE)).toHaveLength(3);
  });

  it('days before counting began are not offered, empty or partly marked', () => {
    const none = { whole: new Set<string>(), known: true };
    const some = new Map([...counts, ['2026-12-17', 0], ['2026-12-16', 2]]);
    expect(missedDays(some, '2026-12-21', none, null, '2026-12-18')).not.toContain('2026-12-17');
    expect(missedDays(some, '2026-12-21', none, null, '2026-12-18')).not.toContain('2026-12-16');
    // Right after a reset the count starts today: nothing to offer.
    expect(missedDays(some, '2026-12-21', none, null, '2026-12-21')).toEqual([]);
    expect(missedDays(new Map([['2026-12-17', 0]]), '2026-12-21', none, null, null)).toEqual([]);
  });

  it('one row of five, three rows when opened', () => {
    expect(chipsShown(3, false)).toEqual({ visible: 3, hasMore: false });
    expect(chipsShown(12, false)).toEqual({ visible: 5, hasMore: true });
    expect(chipsShown(40, true)).toEqual({ visible: 15, hasMore: true });
  });
});

describe('confirm days (web readsMissed)', () => {
  const debt = { confirmDates: ['2026-12-10', '2026-12-11'] };
  const ctx = (date: string) => ({
    isToday: false,
    isPastDay: isPastDay(date, '2026-12-21', debt),
    counting: true,
    firstDayOpen: false,
  });

  it('an unmarked prayer on a confirm date is not read as missed until it is marked', () => {
    expect(rowKind({ status: 'pending' }, ctx('2026-12-10'))).toBe('notLogged');
    expect(rowKind({ status: 'pending' }, ctx('2026-12-12'))).toBe('owedUnlogged');
    expect(rowKind({ status: 'completed' }, ctx('2026-12-10'))).toBe('done');
  });

  it('a past day is one before the open day', () => {
    expect(isPastDay('2026-12-20', '2026-12-21', undefined)).toBe(true);
    expect(isPastDay('2026-12-21', '2026-12-21', undefined)).toBe(false);
  });
});

describe('dates that wait for an auto-mark check-in (web `waits`)', () => {
  const auto = { on: true, due: '2026-12-18', checkInDue: true };
  const kind = (date: string, mark: Parameters<typeof waitingFrom>[0], openDay = '2026-12-21') =>
    rowKind(
      { status: 'pending' },
      {
        isToday: false,
        isPastDay: isPastDay(date, openDay, undefined, waitingFrom(mark)),
        counting: true,
      }
    );

  it('from the check-in date on they are neutral; the day before still reads as owed', () => {
    expect(kind('2026-12-17', auto)).toBe('owedUnlogged');
    expect(kind('2026-12-18', auto)).toBe('notLogged');
    expect(kind('2026-12-20', auto)).toBe('notLogged');
  });

  it('an answer saved before the check-in date still holds later, offline', () => {
    const saved = { ...auto, checkInDue: false }; // read on the 17th, shown on the 19th
    expect(kind('2026-12-18', saved, '2026-12-19')).toBe('notLogged');
    expect(kind('2026-12-17', saved, '2026-12-19')).toBe('owedUnlogged');
  });

  it('nothing waits with auto-mark off or not read yet', () => {
    expect(kind('2026-12-20', { on: false, due: null, checkInDue: false })).toBe('owedUnlogged');
    expect(kind('2026-12-20', undefined)).toBe('owedUnlogged');
  });
});

describe('dates to confirm, by reason', () => {
  it('those auto-mark left are split from those of the day-start switch', () => {
    const debt = {
      confirmDates: ['2026-12-10', '2026-12-19'],
      autoHeld: ['2026-12-19', '2026-12-20'],
    };
    expect(confirmGroups(debt)).toEqual([
      { reason: 'switch', dates: ['2026-12-10'] },
      // 20 December is held but has nothing open, so the server does not ask about it.
      { reason: 'auto', dates: ['2026-12-19'] },
    ]);
  });

  it('an older server sends no autoHeld: all belong to the switch', () => {
    expect(confirmGroups({ confirmDates: ['2026-12-10'] })[0]?.dates).toEqual(['2026-12-10']);
    expect(confirmGroups(undefined).flatMap((g) => g.dates)).toEqual([]);
  });
});

describe('a day opened by link (?date=)', () => {
  it('only a real calendar date opens', () => {
    const { isRealDate } = jest.requireActual<typeof import('@/features/salat/logic/calendar')>(
      '@/features/salat/logic/calendar'
    );
    expect(isRealDate('2026-12-02')).toBe(true);
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2026-02-31')).toBe(false);
    expect(isRealDate('2026-00-10')).toBe(false);
    expect(isRealDate('2026-12-2')).toBe(false);
  });
});
