import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { loadZoneLookup, setDayStartModeLocal } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import { fetchAutoMark, fetchSalatDebt, fetchSalatLog } from '@/features/salat/api/salat';
import { useSalatDebt, useSalatLog } from '@/features/salat/hooks/useSalatReads';
import {
  prayersDue,
  salatDayQuery,
  salatOpenDay,
  salatToday,
  salatWindow,
} from '@/features/salat/logic/salatDay';
import {
  emptySalatLog,
  firstDayOpen,
  isCounting,
  normaliseStatus,
} from '@/features/salat/logic/status';
import { api } from '@/lib/api';
import { createAppQueryClient, setCacheOwner } from '@/lib/query';

// P4-02: the salat reads send what the website sends (`utils/salatDay.ts`, web v5.203.1). Times from core's
// recorded Dhaka day, 2026-12-21: Fajr 05:15, Dhuhr 11:57, ʿAṣr 15:40, Maghrib 17:19, ʿIshāʾ 18:37.

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
/** An instant on 2026-12-21 at Dhaka's clock (UTC+6); a negative hour is the evening before. */
const dhakaAt = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 21, h - 6, m));

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const request = api.request as jest.Mock;

beforeEach(async () => {
  request.mockReset();
  setDayStartModeLocal('fajr');
  savePlace(DHAKA);
  await loadZoneLookup();
});

afterAll(() => clearPlace());

describe('salat day parameters', () => {
  it('in the day: today is the date, openDay left out, begun counts the prayers begun', () => {
    expect(salatDayQuery(dhakaAt(16))).toEqual({ today: '2026-12-21', begun: '3' });
    expect(salatDayQuery(dhakaAt(19))).toEqual({ today: '2026-12-21', begun: '5' });
  });

  it('Isha at 1 AM belongs to the evening before, and nothing of it is swept', () => {
    const night = new Date(Date.UTC(2026, 11, 21, 1 - 6)); // 01:00 on the 21st
    expect(salatToday(night)).toBe('2026-12-20');
    expect(salatOpenDay(night)).toBe('2026-12-20');
    expect(salatDayQuery(night)).toEqual({ today: '2026-12-20', begun: '5' });
  });

  it('after Fajr: the new date, with only Fajr begun', () => {
    expect(salatDayQuery(dhakaAt(5, 16))).toEqual({ today: '2026-12-21', begun: '1' });
    expect(salatToday(dhakaAt(5, 14))).toBe('2026-12-20');
  });

  it('no saved place: begun is none, and yesterday stays open until noon', () => {
    clearPlace();
    expect(prayersDue(dhakaAt(10))).toBeNull();
    expect(salatDayQuery(dhakaAt(10))).toEqual({
      today: '2026-12-21',
      openDay: '2026-12-20',
      begun: 'none',
    });
    expect(salatDayQuery(dhakaAt(13))).toEqual({ today: '2026-12-21', begun: 'none' });
  });

  it('the Hijri (maghrib) day sends prayerDates=1 and keeps the prayer date', () => {
    setDayStartModeLocal('maghrib');
    expect(salatDayQuery(dhakaAt(18))).toEqual({
      today: '2026-12-21',
      begun: '4',
      prayerDates: '1',
    });
    setDayStartModeLocal('midnight');
    expect(salatDayQuery(dhakaAt(18))).toEqual({ today: '2026-12-21', begun: '4' });
  });

  it('a statistics window ends on until and carries openDay only when it is earlier', () => {
    const w = salatWindow('2026-12-21', '2026-11-30', dhakaAt(16));
    expect(w.query).toEqual({ today: '2026-12-21', until: '2026-11-30', begun: '3' });
    expect(w.key).toEqual(['2026-12-21', '2026-11-30']);
    clearPlace();
    const open = salatWindow('2026-12-21', undefined, dhakaAt(9));
    expect(open.query.openDay).toBe('2026-12-20');
    expect(open.key).toEqual(['2026-12-21', { open: '2026-12-20' }]);
  });
});

describe('salat answers', () => {
  it('old statuses read as done; unknown ones as not logged', () => {
    expect(normaliseStatus('prayed')).toBe('completed');
    expect(normaliseStatus('mosque')).toBe('completed');
    expect(normaliseStatus('kaza')).toBe('kaza');
    expect(normaliseStatus('excused')).toBe('pending');
    expect(normaliseStatus(undefined)).toBe('pending');
  });

  it('a first-day prayer stays open only on that date', () => {
    const debt = { firstDay: { date: '2026-12-21', notCounted: ['fajr' as const] } };
    expect(firstDayOpen(debt, '2026-12-21', 'fajr')).toBe(true);
    expect(firstDayOpen(debt, '2026-12-21', 'dhuhr')).toBe(false);
    expect(firstDayOpen(debt, '2026-12-22', 'fajr')).toBe(false);
    expect(firstDayOpen(undefined, '2026-12-21', 'fajr')).toBe(false);
  });

  it('counting is on unless the server says off', () => {
    expect(isCounting(undefined)).toBe(true);
    expect(isCounting({})).toBe(true);
    expect(isCounting({ counting: true })).toBe(true);
    expect(isCounting({ counting: false })).toBe(false);
  });
});

describe('salat requests', () => {
  it('the log asks for its prayer date with the sweep day of the moment', async () => {
    request.mockResolvedValue({ ok: true, log: emptySalatLog('2026-12-20') });
    await fetchSalatLog('A', '2026-12-20', dhakaAt(16));
    expect(request).toHaveBeenCalledWith('/salat', {
      query: { date: '2026-12-20', today: '2026-12-21', begun: '3' },
      asUid: 'A',
    });
  });

  it('the debt sends the sweep day and drops ok', async () => {
    request.mockResolvedValue({ ok: true, owed: {}, totalOwed: 0, since: null, counting: false });
    const debt = await fetchSalatDebt('A', dhakaAt(16));
    expect(request).toHaveBeenCalledWith('/salat/debt', {
      query: { today: '2026-12-21', begun: '3' },
      asUid: 'A',
    });
    expect(debt).toEqual({ owed: {}, totalOwed: 0, since: null, counting: false });
  });
});

describe('salat read hooks', () => {
  const clients: ReturnType<typeof createAppQueryClient>[] = [];
  const mounted: { unmount: () => void | Promise<void> }[] = [];
  afterEach(async () => {
    for (const m of mounted.splice(0)) await m.unmount();
    clients.splice(0).forEach((c) => c.clear());
    setCacheOwner(null);
  });
  const wrapper = () => {
    const client = createAppQueryClient();
    clients.push(client);
    return function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    };
  };

  it('a guest sends nothing and sees an empty day', async () => {
    const log = await renderHook(() => useSalatLog('2026-12-21'), { wrapper: wrapper() });
    mounted.push(log);
    const { result } = log;
    expect(result.current.data).toEqual(emptySalatLog('2026-12-21'));
    const debt = await renderHook(() => useSalatDebt(), { wrapper: wrapper() });
    mounted.push(debt);
    expect(debt.result.current.data).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });

  it('a signed-in account reads its own log and debt', async () => {
    setCacheOwner('A');
    const log = { ...emptySalatLog('2026-12-21'), _id: 'x' };
    request.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/salat' ? { ok: true, log } : { ok: true, owed: {}, totalOwed: 2, since: null }
      )
    );
    const a = await renderHook(() => useSalatLog('2026-12-21'), { wrapper: wrapper() });
    mounted.push(a);
    await waitFor(() => expect(a.result.current.data?._id).toBe('x'));
    const b = await renderHook(() => useSalatDebt(), { wrapper: wrapper() });
    mounted.push(b);
    await waitFor(() => expect(b.result.current.data?.totalOwed).toBe(2));
    expect(request.mock.calls.every((c) => c[1].asUid === 'A')).toBe(true);
  });
});

describe('every salat read sends the sweep day', () => {
  it('each request in the salat api folder carries salatDayQuery or salatWindow', () => {
    /* eslint-disable @typescript-eslint/no-require-imports -- reads the source files */
    const { readdirSync, readFileSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const dir = join(__dirname, '../features/salat/api');
    for (const file of readdirSync(dir)) {
      const source = readFileSync(join(dir, file), 'utf8');
      const reads = source.split('export async function').slice(1);
      for (const fn of reads.filter((f) => f.includes("'GET'") || !f.includes('method:'))) {
        // `GET /api/salat/tahajjud` reads one night and runs no sweep (backend `getTahajjud`).
        if (fn.trimStart().startsWith('fetchTahajjud(')) continue;
        // The kaza ledger reads (history, insights), bounce back (finished days only, `today` = the open day)
        // and the fresh-start list run no sweep either (backend `getDebtHistory`, `getDebtInsights`,
        // `getBounceBack`, statsReset.service).
        if (
          /^(fetchDebtHistory|fetchDebtInsights|fetchBounceBack|fetchStatsResets)\(/.test(
            fn.trimStart()
          )
        ) {
          continue;
        }
        expect(/salatDayQuery\(|salatWindow\(/.test(fn)).toBe(true);
      }
    }
  });
});

describe('the auto-mark read', () => {
  it('sends the day parameters and keeps only what the app shows', async () => {
    request.mockResolvedValue({
      ok: true,
      autoMark: { on: true, due: '2026-12-20', checkInDue: true, every: 3, rev: 1, handled: null },
      checkIn: { due: '2026-12-20', days: [] },
    });
    expect(await fetchAutoMark('A', dhakaAt(16))).toEqual({
      on: true,
      due: '2026-12-20',
      checkInDue: true,
      rev: 1,
      handled: null,
    });
    expect(request).toHaveBeenCalledWith('/salat/auto-mark', {
      query: { today: '2026-12-21', begun: '3' },
      asUid: 'A',
    });
  });
});
