import { loadZoneLookup, setDayStartModeLocal } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import {
  fetchBounceBack,
  fetchDebtHistory,
  fetchJourney,
  fetchStatsResets,
} from '@/features/salat/api/salat';
import {
  areaResets,
  calendarWeeks,
  debtChart,
  hasDebtMoves,
  heatCell,
  howPrayed,
  missedReasons,
  monthStarts,
  mosqueChart,
  niceCeil,
  phaseShares,
  showsLabel,
  smoothPath,
  weekdayBars,
} from '@/features/salat/logic/analyticsCharts';
import { api } from '@/lib/api';

// P4-12b: patterns, kaza, mosque, heatmap and journey (web `SalatAnalyticsPatterns`, `KazaDebtChart`,
// `MosqueTrendChart`, `SalatPrayerCalendar`, `SalatJourneyView`, `utils/resetTracker.ts`, v5.203.1).

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const request = api.request as jest.Mock;
const queryOf = (i = 0) =>
  (request.mock.calls[i] as [string, { query?: Record<string, string> }])[1].query ?? {};

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const dhakaAt = (d: number, h: number) => new Date(Date.UTC(2026, 11, d, h - 6));
const BOX = { width: 330, height: 200, pad: { top: 12, right: 8, bottom: 26, left: 30 } };

beforeEach(async () => {
  request.mockReset();
  setDayStartModeLocal('fajr');
  savePlace(DHAKA);
  await loadZoneLookup();
});
afterAll(() => clearPlace());

describe('the reads', () => {
  it('debt history: days, the prayer date and a past month as until (web useSalatDebtHistory)', async () => {
    request.mockResolvedValue({ ok: true, weeks: [] });
    await fetchDebtHistory('A', 28, dhakaAt(21, 16), '2026-02-28');
    expect(request.mock.calls[0]?.[0]).toBe('/salat/debt/history');
    expect(queryOf()).toEqual({ days: '28', today: '2026-12-21', until: '2026-02-28' });
  });

  it('bounce back reads finished days only: today is the earliest open day', async () => {
    clearPlace(); // no place: yesterday stays open until noon
    request.mockResolvedValue({ available: false });
    await fetchBounceBack('A', dhakaAt(21, 10));
    expect(queryOf()).toEqual({ today: '2026-12-20' });
  });

  it('the journey sends the window of send time and the offset', async () => {
    request.mockResolvedValue({ phases: [] });
    await fetchJourney('A', dhakaAt(21, 16));
    expect(queryOf()).toMatchObject({ today: '2026-12-21', begun: '3' });
    expect(queryOf().timezoneOffset).toBeDefined();
  });

  it('the fresh starts come back as the resets object, empty when absent', async () => {
    request.mockResolvedValue({ ok: true });
    await expect(fetchStatsResets('A')).resolves.toEqual({});
  });
});

describe('patterns', () => {
  it('weekday bars run Friday first; an empty day is a stub', () => {
    const bars = weekdayBars({ 5: { completed: 3, kaza: 1, missed: 1, total: 5 } });
    expect(bars.map((b) => b.jsDay)).toEqual([5, 6, 0, 1, 2, 3, 4]);
    expect(bars[0]).toMatchObject({ has: true, pct: 80, height: 80 });
    expect(bars[1]).toMatchObject({ has: false, pct: 0, height: 4, opacity: 0.15 });
    expect(weekdayBars({ 6: { completed: 0, kaza: 0, missed: 5, total: 5 } })[1]?.height).toBe(6);
  });

  it('how you prayed is hidden when nothing was prayed or paid back', () => {
    expect(howPrayed({ completedCount: 0, kazaCount: 0, debtRepaidCount: 0 })).toBeNull();
    expect(howPrayed({ completedCount: 4, kazaCount: 1, debtRepaidCount: 5 })?.total).toBe(10);
  });

  it('missed reasons: picked ones only, most first', () => {
    expect(missedReasons({ sleep: 1, busy: 3, other: 0 })).toEqual([
      ['busy', 3],
      ['sleep', 1],
    ]);
  });
});

describe('charts', () => {
  it('the kaza axis tops out on a round number', () => {
    expect([1, 5, 6, 11, 23, 26, 120].map(niceCeil)).toEqual([5, 5, 10, 20, 25, 50, 200]);
  });

  it('kaza bars: height in proportion, the chart hidden with no moves', () => {
    const rows = [
      { weekStart: '2026-12-01', weekEnd: '2026-12-07', accumulated: 10, paidBack: 5 },
      { weekStart: '2026-12-08', weekEnd: '2026-12-14', accumulated: 0, paidBack: 0 },
    ];
    const m = debtChart(rows, BOX);
    expect(m.ticks.map((tk) => tk.value)).toEqual([0, 5, 10]);
    expect(m.groups[0]!.accH).toBeCloseTo(162);
    expect(m.groups[0]!.paidH).toBeCloseTo(81);
    expect(hasDebtMoves(rows)).toBe(true);
    expect(hasDebtMoves([{ ...rows[1]! }])).toBe(false);
  });

  it('the mosque line keeps 0 to 100 and closes its area on the base', () => {
    const m = mosqueChart(
      [
        { weekStart: 'a', weekEnd: 'a', mosqueCount: 0, prayedCount: 5, rate: 0 },
        { weekStart: 'b', weekEnd: 'b', mosqueCount: 5, prayedCount: 5, rate: 140 },
      ],
      BOX
    );
    expect(m.pts.map((p) => p.y)).toEqual([174, 12]);
    expect(m.area.endsWith(`L 30 174 Z`)).toBe(true);
    expect(smoothPath([{ x: 1, y: 2 }])).toBe('M 1 2');
  });

  it('about eight labels and always the last', () => {
    const shown = Array.from({ length: 12 }, (_, i) => i).filter((i) => showsLabel(i, 12));
    expect(shown).toEqual([0, 2, 4, 6, 8, 10, 11]);
  });
});

describe('the heatmap', () => {
  const days = Array.from({ length: 10 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    completed: i % 6,
    total: 5,
    logged: i !== 3,
  }));

  it('weeks start on Friday: 1 December 2026 (a Tuesday) sits in row 4', () => {
    const weeks = calendarWeeks(days);
    expect(weeks[0]!.slice(0, 4)).toEqual([null, null, null, null]);
    expect(weeks[0]![4]?.date).toBe('2026-12-01');
    expect(weeks[1]![0]?.date).toBe('2026-12-04'); // a Friday
    expect(calendarWeeks([])).toEqual([]);
  });

  it('a month label sits over the week it starts in', () => {
    const d = [{ date: '2026-11-30', completed: 0, total: 5 }, ...days.slice(0, 2)];
    expect(monthStarts(d)).toEqual([
      { date: '2026-11-30', week: 0 },
      { date: '2026-12-01', week: 0 },
    ]);
  });

  it('a day not logged is faint, unlike a logged day with nothing done', () => {
    expect(heatCell(0, false)).toEqual({ color: 'ink', fill: 0.06 });
    expect(heatCell(0, true).color).toBe('data-none');
    expect(heatCell(5, true)).toEqual({ color: 'data-good', fill: 0.75 });
  });
});

describe('the journey', () => {
  it('on time is Done without Kaza, in percent of the phase prayers', () => {
    expect(phaseShares({ days: 10, done: 30, kaza: 10, missed: 20 })).toEqual({
      onTime: 20,
      onTimePct: 40,
      kazaPct: 20,
      missedPct: 40,
    });
    expect(phaseShares({ days: 0, done: 0, kaza: 0, missed: 0 }).onTimePct).toBe(0);
  });

  it('resets newest first, per area', () => {
    const list = areaResets(
      {
        kaza: {
          date: null,
          history: [
            { date: '2026-10-01', note: '', resetAt: '2026-10-01T05:00:00Z', owedBefore: 12 },
            { date: '2026-11-01', note: 'x', resetAt: '2026-11-01T05:00:00Z' },
          ],
        },
      },
      'kaza'
    );
    expect(list.map((r) => r.date)).toEqual(['2026-11-01', '2026-10-01']);
    expect(areaResets(undefined, 'salat')).toEqual([]);
  });
});
