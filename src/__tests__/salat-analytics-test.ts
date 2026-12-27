import { loadZoneLookup, setDayStartModeLocal } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import { fetchSalatAnalytics } from '@/features/salat/api/salat';
import {
  ALL_TIME_DAYS,
  analyticsWindow,
  breakdownShares,
  excusedInWindow,
  jumuahRate,
  monthOf,
  monthOpen,
  prayerShare,
  showResetNote,
} from '@/features/salat/logic/analytics';
import { api } from '@/lib/api';

// P4-12a: the Salat analytics screen's window and shares (web `useSalatAnalyticsPage`,
// `SalatAnalyticsSummary`, `SalatPerPrayerCards`, `salatAnalyticsToday.test.ts`, v5.203.1).

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const request = api.request as jest.Mock;

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const dhakaAt = (d: number, h: number) => new Date(Date.UTC(2026, 11, d, h - 6));

beforeEach(async () => {
  request.mockReset();
  setDayStartModeLocal('fajr');
  savePlace(DHAKA);
  await loadZoneLookup();
});
afterAll(() => clearPlace());

describe('the window (web salatAnalyticsToday)', () => {
  it('opens on the month of the prayer date: before Fajr on the 1st it is still last month', () => {
    expect(monthOf('2026-11-30')).toEqual({ year: 2026, month: 11 });
  });

  it('the current month counts the days so far and ends today', () => {
    expect(analyticsWindow({ year: 2026, month: 12 }, 30, '2026-12-21')).toEqual({
      days: 21,
      until: '2026-12-21',
    });
  });

  it('a past month is all its days and ends on its last day', () => {
    expect(analyticsWindow({ year: 2026, month: 2 }, 30, '2026-12-21')).toEqual({
      days: 28,
      until: '2026-02-28',
    });
  });

  it('never ends after today', () => {
    expect(analyticsWindow({ year: 2027, month: 1 }, 30, '2026-12-21').until).toBe('2026-12-21');
  });

  it('a period has no end of its own', () => {
    expect(analyticsWindow(null, 90, '2026-12-21')).toEqual({ days: 90 });
  });

  it('a month not yet begun cannot be picked', () => {
    expect(monthOpen(2026, 12, '2026-12-01')).toBe(true);
    expect(monthOpen(2027, 1, '2026-12-31')).toBe(false);
  });
});

describe('the read', () => {
  it('names a past month by until and keeps the real prayer date as today', async () => {
    request.mockResolvedValue({ ok: true });
    await fetchSalatAnalytics('A', 28, dhakaAt(21, 16), '2026-02-28');
    const query = (request.mock.calls[0] as [string, { query: Record<string, string> }])[1].query;
    expect(query).toMatchObject({ days: '28', today: '2026-12-21', until: '2026-02-28' });
  });

  it('before Fajr today is last evening, never the civil date', async () => {
    request.mockResolvedValue({});
    await fetchSalatAnalytics('A', 30, dhakaAt(22, 3));
    const query = (request.mock.calls[0] as [string, { query: Record<string, string> }])[1].query;
    expect(query.today).toBe('2026-12-21');
    expect(query.until).toBeUndefined();
  });
});

describe('the summary', () => {
  it('shows the reset note when the window was shortened, never for all time', () => {
    expect(showResetNote({ totalDays: 12, periodDays: 30 }, 30)).toBe(true);
    expect(showResetNote({ totalDays: 30, periodDays: 30 }, 30)).toBe(false);
    expect(showResetNote({ totalDays: 12, periodDays: 3650 }, ALL_TIME_DAYS)).toBe(false);
  });

  it('excused days do not shorten the window, and nothing is said while they are not known', () => {
    expect(showResetNote({ totalDays: 24, periodDays: 30 }, 30, 6)).toBe(false);
    expect(showResetNote({ totalDays: 20, periodDays: 30 }, 30, 6)).toBe(true);
    expect(showResetNote({ totalDays: 24, periodDays: 30 }, 30, null)).toBe(false);
  });

  it('counts the excused days of the window only, both ends included', () => {
    const whole = new Set(['2026-11-24', '2026-11-25', '2026-12-10', '2026-12-24', '2026-12-25']);
    expect(excusedInWindow(whole, { days: 30, until: '2026-12-24' })).toBe(3);
  });

  it("Jumu'ah attendance: none for a sister or without a Friday", () => {
    expect(jumuahRate({ fridayCount: 4, jumuahAttendedCount: 3 }, false)).toBe(75);
    expect(jumuahRate({ fridayCount: 4, jumuahAttendedCount: 3 }, true)).toBeNull();
    expect(jumuahRate({ fridayCount: 0, jumuahAttendedCount: 0 }, false)).toBeNull();
  });

  it('breakdown shares of all prayers, none when there are none', () => {
    expect(
      breakdownShares({ completedCount: 5, kazaCount: 3, missedCount: 2, totalPossiblePrayers: 10 })
    ).toEqual({ done: 50, kaza: 30, missed: 20 });
    expect(
      breakdownShares({ completedCount: 0, kazaCount: 0, missedCount: 0, totalPossiblePrayers: 0 })
    ).toEqual({ done: 0, kaza: 0, missed: 0 });
  });

  it('a prayer card counts Done and Kaza out of the days, and an absent prayer as zero', () => {
    const s = prayerShare(
      {
        completed: 20,
        kaza: 4,
        missed: 6,
        pending: 0,
        mosque: 2,
        jamat: 1,
        tasbeeh: 0,
        currentStreak: 3,
        bestStreak: 9,
      },
      30
    );
    expect([s.done, s.pct]).toEqual([24, 80]);
    expect(prayerShare(undefined, 30).pct).toBe(0);
    expect(prayerShare(undefined, 0).pct).toBe(0);
  });
});
