import { fastDate, loadZoneLookup, nightDate, ramadanWindow } from '@bustandeen/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { applyServerProfile } from '@/features/auth/profile';
import {
  daysWhere,
  fastClock,
  ramadanBasis,
  ramadanFasts,
  ramadanMoment,
} from '@/features/fasting/logic/ramadan';
import { RamadanScreen } from '@/features/fasting/screens/RamadanScreen';
import { resetFastingWritesForTests } from '@/features/fasting/store';
import type { FastingLog } from '@/features/fasting/types';
import { GUEST_SUMMARY } from '@/features/quran/logic/khatam';
import { chooseHijri } from '@/features/hijri/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { resetSalatWritesForTests } from '@/features/salat/store';
import { setLang } from '@/features/settings/langStore';
import { i18n } from '@/lib/i18n';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { appOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';
import { ToastProvider } from '@/ui/Overlays';

// P7-06: the Ramadan page on real reads and writes, against a small stand-in for the server. Ramadan 1448 by Umm
// al-Qura is 2027-02-08 to 2027-03-08; Bangladesh is a day later. Dhaka's times in February: Fajr about 05:20,
// Maghrib about 17:50.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockIds).padStart(12, '0')}`,
}));
// One database for a whole test, so an app kill (the stores forgotten) keeps what was written.
let mockRunner: unknown = null;
jest.mock('@/db/runner', () => ({
  openSqlRunner: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    mockRunner ??= helpers.runner(await helpers.openMigrated());
    return mockRunner;
  },
}));
const mockAuth: { status: string; verified: boolean; user: { uid: string } | null } = {
  status: 'signed_in',
  verified: true,
  user: { uid: 'u1' },
};
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
const mockPush = jest.fn();
const mockRouter = {
  push: mockPush,
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, [run]),
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: jest.fn() },
}));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
/** An instant on `day` at Dhaka's clock. */
const dhaka = (day: string, h: number, m = 0) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + ((h - 6) * 60 + m) * 60_000);

type Sent = { method: string; path: string; body: Record<string, unknown> };
let server: {
  logs: Map<string, FastingLog>;
  nights: Set<string>;
  prayers: Record<string, { status: string }>;
  cycle: unknown;
  down: boolean;
  /** The night of the last tahajjud saved. */
  tahajjud?: string;
  /** Āyāt of the khatam read in order, and today; absent before one has begun. */
  khatam?: { read: number; today: number };
  sent: Sent[];
};
const ramadanLog = (date: string, over: Partial<FastingLog> = {}): FastingLog => ({
  date,
  category: 'ramadan',
  voluntaryKind: 'general',
  status: 'completed',
  ...over,
});

function respond(
  path: string,
  opts: { method?: string; body?: Record<string, unknown>; query?: Record<string, string> } = {}
) {
  if (server.down) throw new ApiError({ kind: 'network' });
  const method = opts.method ?? 'GET';
  const body = opts.body ?? {};
  if (method !== 'GET') {
    server.sent.push({ method, path, body });
    if (path === '/fasting/log') server.logs.set(body.date as string, body as never);
    else if (path.startsWith('/fasting/log?')) server.logs.delete(path.split('date=')[1] ?? '');
    else if (path === '/fasting/tarawih')
      server.nights[body.tarawih ? 'add' : 'delete'](body.night as string);
    else if (path === '/salat/tahajjud')
      server.tahajjud = body.done ? (body.night as string) : undefined;
    else if (path === '/salat/prayer')
      server.prayers[body.prayer as string] = { status: body.status as string };
    return { ok: true };
  }
  if (path === '/fasting') return { log: server.logs.get(opts.query?.date ?? '') ?? null };
  if (path === '/salat/tahajjud' && server.tahajjud)
    return {
      nights: 1,
      currentStreak: 1,
      bestStreak: 1,
      entry: server.tahajjud === opts.query?.night ? { rakat: 2 } : null,
    };
  if (path === '/fasting/history') return { logs: [...server.logs.values()] };
  if (path === '/fasting/tarawih') return { nights: [...server.nights] };
  if (path === '/fasting/summary')
    return {
      profile: { qadaOwed: 0, kaffarah: { active: false, targetDays: 60 }, vows: [] },
      qadaCompleted: 0,
      kaffarah: { completed: 0, currentRun: 0, runStale: false },
      stats: {},
      recentLogs: [...server.logs.values()],
    };
  if (path === '/salat')
    return { log: { date: opts.query?.date, prayers: server.prayers, nafl: { completed: false } } };
  if (path === '/quran/summary')
    return {
      ...GUEST_SUMMARY,
      todayAyat: 12,
      todayByTrack: { khatam: server.khatam?.today ?? 0, read: 12, listen: 0 },
      profile: {
        ...GUEST_SUMMARY.profile,
        dailyGoalAyat: 20,
        currentAyah: server.khatam?.read ?? 0,
        khatamStartedAt: server.khatam ? '2027-02-08T04:00:00.000Z' : null,
      },
    };
  if (path === '/cycle/summary') return server.cycle;
  if (path === '/user/prefs') return { ok: true, prefs: {} };
  return {};
}

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
async function open() {
  await render(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>
        <RamadanScreen />
      </ToastProvider>
    </QueryClientProvider>
  );
  await settle();
}
function forget() {
  queryClient().clear();
  resetFastingWritesForTests();
  resetSalatWritesForTests();
  resetAppOutboxForTests();
}
/** The app killed and opened again: the server copy and the stores are gone, the phone's database stays. */
async function kill() {
  await screen.unmount();
  forget();
}
const sync = () => act(async () => void (await (await appOutbox()).flush()));
const at = (day: string, h = 13, m = 0) => jest.setSystemTime(dhaka(day, h, m));
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
const has = (id: string) => screen.queryByTestId(id) !== null;
const clock = () => screen.getByTestId('ramadan-clock').props.accessibilityLabel as string;
/** The spoken label of a day in "Your month", by its number. */
const cell = (n: number) =>
  screen.getByLabelText(new RegExp(`^Ramadan ${n},`)).props.accessibilityLabel as string;

beforeAll(() => {
  jest.useFakeTimers({
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'performance',
      'hrtime',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
    ],
  });
});
afterAll(() => {
  jest.useRealTimers();
  clearPlace();
  setCacheOwner(null);
});
beforeEach(async () => {
  Object.assign(mockAuth, { status: 'signed_in', verified: true, user: { uid: 'u1' } });
  server = {
    logs: new Map(),
    nights: new Set(),
    prayers: {},
    cycle: {},
    down: false,
    sent: [],
  };
  mockRunner = null;
  mockPush.mockClear();
  api.request.mockReset();
  api.request.mockImplementation(async (path: string, opts) => respond(path, opts));
  for (const k of [
    PREF_KEYS.hijriCountry,
    PREF_KEYS.moonSighting,
    PREF_KEYS.hijriOffset,
    PREF_KEYS.hijriManual,
    PREF_KEYS.profile,
  ])
    prefStore.remove(k);
  applyServerProfile('u1', { gender: 'male' });
  setLang('en');
  savePlace(DHAKA);
  await loadZoneLookup();
  setCacheOwner('u1');
  at('2027-02-20'); // the 13th fast
});
afterEach(forget);

/** A month starting on `first`, as core would give it. */
const windowFrom = (first: string, today: string) =>
  ramadanWindow(today, (date) => {
    const n = Math.round((Date.parse(date) - Date.parse(first)) / 86_400_000);
    return n < 0
      ? { year: 1448, month: 8, day: 30 + n }
      : n < 29
        ? { year: 1448, month: 9, day: n + 1 }
        : { year: 1448, month: 10, day: n - 28 };
  })!;

describe('logic', () => {
  const today = { sehri: dhaka('2027-02-20', 5, 15), maghrib: dhaka('2027-02-20', 17, 55) };
  const tomorrow = { sehri: dhaka('2027-02-21', 5, 14), maghrib: dhaka('2027-02-21', 17, 55) };

  it("counts to suhoor, then iftar, then tomorrow's suhoor", () => {
    expect(fastClock(dhaka('2027-02-20', 4), today, tomorrow)).toEqual({
      next: 'suhoor',
      until: today.sehri,
      tomorrow: false,
    });
    expect(fastClock(today.sehri, today, tomorrow).next).toBe('iftar');
    expect(fastClock(dhaka('2027-02-20', 17, 54), today, tomorrow).until).toBe(today.maghrib);
    expect(fastClock(today.maghrib, today, tomorrow)).toEqual({
      next: 'suhoor',
      until: tomorrow.sehri,
      tomorrow: true,
    });
  });
  it('the eve holds the first night; the evening after the last fast holds none', () => {
    const w = windowFrom('2027-02-08', '2027-02-07');
    expect(ramadanMoment(w, '2027-02-07')).toEqual({ kind: 'before' });
    expect(ramadanMoment(w, '2027-02-08')).toEqual({ kind: 'in', fast: 0, night: 1 });
    const last = windowFrom('2027-02-08', '2027-03-08');
    expect(ramadanMoment(last, '2027-03-08')).toEqual({ kind: 'in', fast: 29, night: 29 });
    expect(ramadanMoment(last, '2027-03-09')).toEqual({ kind: 'in', fast: 29, night: null });
  });
  it('counts Ramadan fasts only, by date', () => {
    const w = windowFrom('2027-02-08', '2027-02-20');
    const logs: Record<string, FastingLog> = {
      '2027-02-08': ramadanLog('2027-02-08'),
      '2027-02-09': ramadanLog('2027-02-09', { category: 'voluntary' }),
      '2027-02-10': ramadanLog('2027-02-10', { status: 'broken' }),
    };
    expect([...ramadanFasts(w, (d) => logs[d])]).toEqual([
      [1, 'completed'],
      [3, 'broken'],
    ]);
    expect(daysWhere(w, (d) => d >= '2027-03-07')).toEqual([28, 29]);
  });
  it('says what the first day rests on', () => {
    const record = (hijriMonth: number) => ({
      country: 'BD',
      hijriYear: 1448,
      hijriMonth,
      startDate: '2027-02-09',
    });
    const src = (source: 'manual' | 'country' | 'none', month?: number) =>
      ramadanBasis(
        { source, offset: 0, certain: true, record: month ? record(month) : null } as never,
        1448
      );
    expect(src('manual')).toEqual({ kind: 'manual' });
    expect(src('none')).toEqual({ kind: 'ummAlQura' });
    expect(src('country', 9)).toEqual({ kind: 'announced', country: 'BD' });
    expect(src('country', 8)).toEqual({ kind: 'forecast', country: 'BD' });
    // The person's own answer is never called an announcement.
    const own = (hijriMonth: number) =>
      ramadanBasis(
        {
          source: 'country',
          offset: 0,
          certain: true,
          record: { ...record(hijriMonth), id: 'own' },
        } as never,
        1448
      );
    expect(own(9)).toEqual({ kind: 'own' });
    expect(own(10)).toEqual({ kind: 'ownForecast' });
  });
});

describe('which day it is', () => {
  it('Umm al-Qura starts on 8 February', async () => {
    at('2027-02-08');
    await open();
    expect(screen.getByText('Day 1')).toBeTruthy();
  });
  it('a day later for the person who is one day behind', async () => {
    chooseHijri(-1);
    at('2027-02-08');
    await open();
    expect(has('ramadan-countdown')).toBe(true);
    expect(has('prepare-quran')).toBe(true);
    expect(screen.getByText(i18n.t('ramadan.nightOfDecree'))).toBeTruthy();
    await kill();
    at('2027-02-09');
    await open();
    expect(screen.getByText('Day 1')).toBeTruthy();
  });
  it('a Shawwāl record makes 10 March the 30th fast (Bangladesh)', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    const rec = (hijriMonth: number, startDate: string) => ({
      country: 'BD',
      hijriYear: 1448,
      hijriMonth,
      startDate,
    });
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([rec(9, '2027-02-09')]));
    at('2027-03-10');
    await open();
    const forecast = screen.queryByText('Day 30') !== null;
    expect(screen.getByText('Possible day 30')).toBeTruthy();
    await kill();
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([rec(9, '2027-02-09'), rec(10, '2027-03-11')])
    );
    await open();
    expect(forecast).toBe(false);
    expect(screen.getByText('Day 30')).toBeTruthy();
  });
});

describe('the month timetable (P7-19)', () => {
  it("is not next year's while today may still be Eid", async () => {
    at('2027-03-10');
    await open();
    expect(has('ramadan-maybe-eid')).toBe(true);
    expect(has('ramadan-timetable')).toBe(false);
  });
  const today = () =>
    screen.getByLabelText(/^Fast \d+, .*Today/).props.accessibilityLabel as string;
  it("is on the page in Ramadan, at today's fast, with the arch's own times", async () => {
    at('2027-02-20');
    await open();
    expect(today()).toMatch(/^Fast 13,/);
    const [suhoor, iftar] = /Suhoor ends (.+ AM), Iftar (.+ PM)/.exec(today())!.slice(1);
    // The arch and the row: the same minute.
    expect(screen.getAllByText(suhoor!).length).toBeGreaterThan(1);
    expect(screen.getAllByText(iftar!).length).toBeGreaterThan(1);
  });
  it('is on the page before Ramadan too, and leads to the place page without one', async () => {
    at('2027-01-20');
    await open();
    expect(has('ramadan-countdown')).toBe(true);
    expect(has('timetable-1')).toBe(true);
    await kill();
    clearPlace();
    await open();
    await press('timetable-set-place');
    expect(mockPush).toHaveBeenCalledWith('/place');
  });
});

describe('the possible 30th fast', () => {
  const rec = (hijriMonth: number, startDate: string) => ({
    country: 'BD',
    hijriYear: 1448,
    hijriMonth,
    startDate,
  });
  beforeEach(() => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([rec(9, '2027-02-09')]));
  });
  const IF_30 = /If Ramadan has 30 days/;

  it('the evening of the 29th: times and tarawih only if there is a 30th, and no countdown to it', async () => {
    at('2027-03-09', 20);
    await open();
    expect(screen.getByText('Day 29')).toBeTruthy();
    expect(screen.getByText('of 29 or 30')).toBeTruthy();
    expect(screen.getByText('Tomorrow · If Ramadan has 30 days')).toBeTruthy();
    expect(has('ramadan-clock')).toBe(false);
    expect(screen.getAllByText('Night 30 of Ramadan · If Ramadan has 30 days').length).toBe(2);
    expect(cell(30)).toMatch(IF_30);
    expect(cell(29)).not.toMatch(IF_30);
  });
  it('the day itself: never plain Eid nor a plain day 30, and a fast can be kept', async () => {
    at('2027-03-10');
    await open();
    expect(screen.getByText('Possible day 30')).toBeTruthy();
    expect(screen.getByText(i18n.t('ramadan.thirtiethOrEid'))).toBeTruthy();
    await press('ramadan-log');
    expect(screen.queryByText(/Day 30 fasted/)).toBeNull();
    await sync();
    expect(server.logs.get('2027-03-10')).toMatchObject({
      category: 'ramadan',
      hijriDay: { month: 10, day: 1, certain: false },
    });
  });
  it('the own adjustment is no announcement: that fast is not sent as a certain Eid', async () => {
    chooseHijri(-1);
    at('2027-03-10');
    await open();
    await press('ramadan-log');
    await sync();
    expect(server.logs.get('2027-03-10')).toMatchObject({ hijriDay: { certain: false } });
  });
  it('the day after, still not announced: it may be Eid', async () => {
    at('2027-03-11');
    await open();
    expect(has('ramadan-maybe-eid')).toBe(true);
  });
  it('announced as 29 days: the page is past the month and says nothing of a 30th', async () => {
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([rec(9, '2027-02-09'), rec(10, '2027-03-10')])
    );
    at('2027-03-09', 20);
    await open();
    expect(screen.getByText('of 29')).toBeTruthy();
    expect(screen.queryByText(IF_30)).toBeNull();
    await kill();
    at('2027-03-10');
    await open();
    expect(has('ramadan-countdown')).toBe(true);
    expect(has('ramadan-maybe-eid')).toBe(false);
  });
});

describe('the clock', () => {
  it.each([
    [4, 0, 'Suhoor'],
    [13, 0, 'Iftar'],
    [19, 0, 'Suhoor'],
  ])('at %i:%i counts to %s', async (h, m, word) => {
    at('2027-02-20', h, m);
    await open();
    expect(clock()).toMatch(new RegExp(`^${word}.*\\d\\d:\\d\\d:\\d\\d$`));
    expect(screen.queryByText('Tomorrow') !== null).toBe(h === 19);
  });
  it('without a place asks for one, and the fast can still be logged', async () => {
    clearPlace();
    await open();
    expect(has('ramadan-clock')).toBe(false);
    expect(has('ramadan-set-place')).toBe(true);
    await press('ramadan-log');
    await sync();
    expect(server.logs.has('2027-02-20')).toBe(true);
  });
});

describe('the fast', () => {
  it('logs today as a completed Ramadan fast', async () => {
    await open();
    await press('ramadan-log');
    await sync();
    expect(server.sent.filter((s) => s.path === '/fasting/log').map((s) => s.body)).toEqual([
      expect.objectContaining({ date: '2027-02-20', category: 'ramadan', status: 'completed' }),
    ]);
    expect(has('ramadan-log')).toBe(false);
    expect(cell(13)).toContain('fasted');
  });
  it('the sun sets and the light goes round once, only for the tap', async () => {
    const lights = () =>
      ['fast-sunset', 'card-light'].map(
        (id) => screen.queryAllByTestId(id, { includeHiddenElements: true }).length
      );
    await open();
    expect(lights()).toEqual([0, 0]);
    await press('ramadan-log');
    expect(lights()).toEqual([1, 1]);
    await screen.unmount();
    await open(); // the same fast, kept already
    expect(has('ramadan-mistake')).toBe(true);
    expect(lights()).toEqual([0, 0]);
  });
  it("after Maghrib it is still that day's fast", async () => {
    at('2027-02-20', 20);
    expect(fastDate(new Date())).toBe('2027-02-20');
    await open();
    await press('ramadan-log');
    await sync();
    expect([...server.logs.keys()]).toEqual(['2027-02-20']);
  });
  it('logged by mistake: one DELETE, and it can be logged again', async () => {
    server.logs.set('2027-02-20', ramadanLog('2027-02-20'));
    await open();
    await press('ramadan-mistake');
    await fireEvent.press(screen.getByText('Yes, remove it'));
    await settle();
    await sync();
    expect(server.sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'DELETE /fasting/log?date=2027-02-20',
    ]);
    expect(has('ramadan-log')).toBe(true);
  });
  it('a past day with nothing logged is never called missed', async () => {
    await open();
    expect(cell(5)).toContain('Not logged');
    expect(cell(5)).not.toMatch(/miss/i);
  });
  it('offline, the fast and tarawih outlive an app kill and arrive once', async () => {
    server.down = true;
    at('2027-02-20', 20);
    await open();
    await press('ramadan-log');
    await press('ramadan-tarawih');
    await sync();
    await kill();
    server.down = false;
    // What waited an hour ago may be tried again.
    at('2027-02-20', 21);
    await open();
    expect(has('ramadan-log')).toBe(false);
    await sync();
    await sync();
    expect(server.sent.map((s) => s.path).sort()).toEqual(['/fasting/log', '/fasting/tarawih']);
    expect([...server.nights]).toEqual(['2027-02-21']);
  });
});

describe('the nights', () => {
  it('tarawih begins on the eve and is not offered on an announced Eid night', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'SA');
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ country: 'SA', hijriYear: 1448, hijriMonth: 10, startDate: '2027-03-09' }])
    );
    at('2027-02-07', 13);
    await open();
    expect(has('ramadan-countdown')).toBe(true);
    await kill();
    at('2027-02-07', 19);
    await open();
    expect(has('ramadan-log')).toBe(false);
    await press('ramadan-tarawih');
    await sync();
    expect([...server.nights]).toEqual(['2027-02-08']);
    await kill();
    at('2027-03-08', 19);
    await open();
    expect(has('ramadan-tarawih')).toBe(false);
    expect(has('ramadan-clock')).toBe(false);
    expect(has('ramadan-log')).toBe(true); // the 29th fast can still be logged
  });
  it('the last ten open at the iftar of the 20th fast, and name an odd night only at night', async () => {
    at('2027-02-27', 13);
    await open();
    expect(has('ramadan-last-ten')).toBe(false);
    await kill();
    at('2027-02-27', 19);
    expect(nightDate(new Date())).toBe('2027-02-28');
    await open();
    expect(has('ramadan-last-ten')).toBe(true);
    expect(screen.getByText(/^Tonight is/)).toBeTruthy();
    await kill();
    at('2027-02-28', 13);
    await open();
    expect(has('ramadan-last-ten')).toBe(true);
    expect(screen.queryByText(/^Tonight is/)).toBeNull();
  });
  it('marks nights 21, 23, 25, 27 and 29', async () => {
    await open();
    const odd = Array.from({ length: 29 }, (_, i) => i + 1).filter((n) =>
      cell(n).includes('odd night')
    );
    expect(odd).toEqual([21, 23, 25, 27, 29]);
  });
});

describe('the thing of the hour', () => {
  const NOW = ['suhoor', 'khatam', 'iftar', 'night'];
  const shown = () => NOW.filter((id) => has(`ramadan-now-${id}`));
  const step = (id: string) => screen.getByTestId(`ramadan-step-${id}`).props.accessibilityLabel;

  it.each([
    [1, 0, ['night']],
    [4, 30, ['suhoor']],
    [13, 0, ['khatam']],
    [17, 40, ['iftar']],
    [19, 0, ['night']],
  ])('at %i:%i: %s only', async (h, m, cards) => {
    at('2027-02-20', h, m);
    await open();
    expect(shown()).toEqual(cards);
    expect(has('ramadan-sky')).toBe(true);
  });
  it('before Fajr there is no fast to log yet; tahajjud is kept for this night', async () => {
    at('2027-02-20', 4, 30);
    await open();
    expect(has('ramadan-log')).toBe(false);
    await press('ramadan-now-tahajjud');
    await sync();
    expect(step('tahajjud')).toBe('Tahajjud, Done');
    expect(server.sent.map((s) => s.body)).toEqual([
      expect.objectContaining({ night: '2027-02-20' }),
    ]);
  });
  it('the pages of today, shared over the days left and the prayers left', async () => {
    // 20 February to 8 March are 17 fasts; the first page of 604 is read.
    server.khatam = { read: 7, today: 7 };
    await open();
    expect(screen.getByText('1 of 36 pages today')).toBeTruthy();
    // From Dhuhr on: Dhuhr, Asr, Maghrib and Isha.
    expect(screen.getByText('About 9 after each salat, and today is done.')).toBeTruthy();
    await press('ramadan-now-read');
    expect(mockPush).toHaveBeenLastCalledWith('/quran/khatam-read');
  });
  it('a khatam is offered, never begun by itself', async () => {
    await open();
    await press('ramadan-now-begin');
    expect(mockPush).toHaveBeenLastCalledWith('/quran/khatam');
    expect(server.sent).toEqual([]);
  });
  it('after Maghrib the steps are those of the next fast, and tahajjud waits for Isha', async () => {
    server.logs.set('2027-02-20', ramadanLog('2027-02-20'));
    at('2027-02-20', 17, 40);
    await open();
    expect(step('iftar')).toBe('Iftar, Done');
    await kill();
    at('2027-02-20', 18, 20);
    await open();
    expect(step('iftar')).toBe('Iftar');
    expect(step('tarawih')).toBe('Tarawih, now');
    expect(has('ramadan-now-tahajjud')).toBe(false);
    await press('ramadan-now-tarawih');
    await sync();
    expect([...server.nights]).toEqual(['2027-02-21']);
    expect(step('tarawih')).toBe('Tarawih, Done');
  });
  it('the ten nights: tarawih that was logged, and no 30th that is not known', async () => {
    server.nights.add('2027-02-28');
    at('2027-03-01', 19);
    await open();
    const night = (n: number) =>
      screen.queryByTestId(`ramadan-night-${n}`)?.props.accessibilityLabel as string | undefined;
    expect(night(21)).toBe('Night 21 of Ramadan, Tarawih: Done');
    // Tonight is named, and looks prayed only once tarawih is logged.
    expect(night(22)).toBe('Night 22 of Ramadan');
    expect(night(23)).toBe('Night 23 of Ramadan, Tonight');
    expect(has('ramadan-prayed-21')).toBe(true);
    expect(has('ramadan-prayed-23')).toBe(false);
    expect(screen.getByText(/Dot: tonight\./)).toBeTruthy();
    expect(night(29)).toBe('Night 29 of Ramadan');
    expect(night(30)).toBe('Night 30 of Ramadan, If Ramadan has 30 days');
    await press('ramadan-now-tarawih');
    await sync();
    expect(night(23)).toBe('Night 23 of Ramadan, Tonight, Tarawih: Done');
    expect(has('ramadan-prayed-23')).toBe(true);
    // By day no night is tonight.
    await kill();
    at('2027-03-02', 13);
    await open();
    expect(night(23)).toBe('Night 23 of Ramadan, Tarawih: Done');
    expect(screen.queryByText(/Dot: tonight\./)).toBeNull();
  });
  it('without a place there are no hours, so no card and no steps', async () => {
    clearPlace();
    await open();
    expect(shown()).toEqual([]);
    expect(has('ramadan-steps')).toBe(false);
  });
  it.each([4, 13, 19])('on her whole Rayhanah day nothing is asked, at %i:00', async (h) => {
    applyServerProfile('u1', { gender: 'female' });
    server.cycle = {
      active: { startDate: '2027-02-18' },
      logs: [{ startDate: '2027-02-18' }],
      partialDays: [],
    };
    at('2027-02-20', h, 30);
    await open();
    expect(shown()).toEqual([]);
    expect(has('ramadan-steps')).toBe(false);
  });
});

describe('Rayhanah days', () => {
  beforeEach(() => {
    applyServerProfile('u1', { gender: 'female' } as never);
  });
  it('today excused: one word, nothing to log, and no card or note about her days', async () => {
    server.cycle = {
      active: { startDate: '2027-02-18' },
      logs: [{ startDate: '2027-02-18' }],
      partialDays: [],
    };
    await open();
    expect(has('excused-fast')).toBe(true);
    expect(
      screen.queryByText(/Rayhanah|You are excused|lifted|make up|qaḍā|excused day/i)
    ).toBeNull();
    for (const id of ['ramadan-log', 'ramadan-tarawih', 'ramadan-tahajjud'])
      expect(has(id)).toBe(false);
    for (const n of [11, 12, 13]) expect(cell(n)).toContain('Excused');
  });
  it('past the longest days there is still nothing to log, and after her last excused day she can log again', async () => {
    const cycle = (lastExcusedDay: string | null) => ({
      active: { startDate: '2027-02-08', beyondMax: true, lastExcusedDay },
      logs: [{ startDate: '2027-02-08' }],
      excusedDays: [],
      fastEpisodes: [{ from: '2027-02-08', to: lastExcusedDay }],
    });
    server.cycle = cycle(null);
    await open();
    expect(has('excused-fast')).toBe(true);
    expect(screen.queryByText(/last excused day/)).toBeNull();
    await kill();
    server.cycle = cycle('2027-02-17');
    await open();
    expect(has('excused-fast')).toBe(false);
    expect(has('ramadan-log')).toBe(true);
    expect(cell(10)).toContain('Excused');
    expect(cell(11)).not.toContain('Excused');
  });
  it('the day it starts, the prayers before it stay hers to mark', async () => {
    server.cycle = {
      active: { startDate: '2027-02-20' },
      logs: [{ startDate: '2027-02-20' }],
      partialDays: [{ date: '2027-02-20', excused: ['asr', 'maghrib', 'isha'] }],
    };
    at('2027-02-20', 17);
    await open();
    expect(has('excused-fast')).toBe(true);
    expect(screen.getByLabelText(/Fajr.*Done|Done.*Fajr/)).toBeTruthy();
    expect(screen.queryByLabelText(/Asr.*Done|Done.*Asr/)).toBeNull();
  });
  it('discreet mode: no word, colour or count of her days', async () => {
    api.request.mockImplementation(async (path: string, opts) =>
      path === '/user/prefs'
        ? { prefs: { bustandeen_discreet_mode: { v: '1', t: 1 } } }
        : respond(path, opts)
    );
    server.cycle = {
      active: { startDate: '2027-02-18' },
      logs: [{ startDate: '2027-02-18' }],
      partialDays: [],
    };
    at('2027-02-20', 13);
    await open();
    expect(screen.queryByText(/excused|rayhanah|qada/i)).toBeNull();
    expect(screen.queryByLabelText(/excused/i)).toBeNull();
    expect(has('excused-fast')).toBe(false);
    expect(has('ramadan-log')).toBe(false);
  });
  it('discreet mode: an excused prayer and a prayed one are the same short row', async () => {
    api.request.mockImplementation(async (path: string, opts) =>
      path === '/user/prefs'
        ? { prefs: { bustandeen_discreet_mode: { v: '1', t: 1 } } }
        : respond(path, opts)
    );
    // Her days began at Dhuhr: Fajr was prayed, Dhuhr is excused.
    server.prayers = { fajr: { status: 'completed' } };
    server.cycle = {
      active: { startDate: '2027-02-20' },
      logs: [{ startDate: '2027-02-20' }],
      partialDays: [],
      excusedDays: [{ date: '2027-02-20', excused: ['dhuhr', 'asr', 'maghrib', 'isha'] }],
    };
    at('2027-02-20', 13);
    await open();
    const label = (id: string) =>
      screen.getByTestId(`ramadan-prayer-${id}`).props.accessibilityLabel as string;
    expect(label('fajr')).toBe('Fajr, Done');
    expect(label('dhuhr')).toBe('Dhuhr, Done');
    expect(has('ramadan-prayer-asr')).toBe(false);
    await press('ramadan-prayer-dhuhr');
    expect(label('dhuhr')).toBe('Dhuhr, Done, Nothing to change for this salat.');
    // The prayed one opens its buttons.
    await press('ramadan-prayer-fajr');
    expect(has('ramadan-prayer-fajr')).toBe(false);
    expect(screen.getByLabelText(/Fajr.*Kaza|Kaza.*Fajr/)).toBeTruthy();
  });
  it('a past excused day is excused, never missed, and today can be logged', async () => {
    server.cycle = {
      active: null,
      logs: [{ startDate: '2027-02-10', endDate: '2027-02-12' }],
      partialDays: [],
    };
    await open();
    for (const n of [3, 4, 5]) expect(cell(n)).toContain('Excused');
    expect(cell(6)).toContain('Not logged');
    expect(has('ramadan-log')).toBe(true);
  });
});

describe("tahajjud keeps the Salat tab's night", () => {
  const nightSent = () => server.sent.filter((s) => 'night' in s.body).map((s) => s.body);
  it.each([
    ['by day: last night', 13, '2027-02-20', false],
    ['between Maghrib and Isha: still last night, and it says so', 18.25, '2027-02-20', false],
    ['after Isha: tonight, with its moment', 21, '2027-02-21', true],
  ])('%s', async (_name, h, night, tonight) => {
    at('2027-02-20', Math.floor(h), (h % 1) * 60);
    await open();
    expect(screen.queryByText(/^Night of Saturday/) !== null).toBe(h === 18.25);
    await press('ramadan-tahajjud');
    await sync();
    expect(nightSent()).toEqual([expect.objectContaining({ night, done: true })]);
    expect('at' in nightSent()[0]!).toBe(tonight);
  });
  it('tarawih between Maghrib and Isha is still for the night that has begun', async () => {
    at('2027-02-20', 18, 15);
    await open();
    await press('ramadan-tarawih');
    await sync();
    expect(nightSent()).toEqual([{ night: '2027-02-21', tarawih: true }]);
  });
});

describe('worship and guests', () => {
  it('every Quran entry leads to the Quran tab (BETA-01)', async () => {
    at('2027-01-20');
    await open();
    await press('prepare-quran');
    await kill();
    at('2027-02-27', 19);
    await open();
    await press('worship-quran');
    await press('ramadan-read-quran');
    expect(mockPush.mock.calls).toEqual([['/quran'], ['/quran'], ['/quran']]);
  });
  it('shows real numbers and marks a prayer', async () => {
    server.prayers = { fajr: { status: 'completed' } };
    await open();
    expect(screen.getByTestId('worship-salat').props.accessibilityLabel).toContain('1/5');
    expect(screen.getByTestId('worship-quran').props.accessibilityLabel).toContain('12/20');
    await fireEvent.press(screen.getByLabelText('Dhuhr, Done'));
    await settle();
    await sync();
    expect(server.sent[0]).toMatchObject({
      path: '/salat/prayer',
      body: { date: '2027-02-20', prayer: 'dhuhr', status: 'completed' },
    });
    expect(screen.getByTestId('worship-salat').props.accessibilityLabel).toContain('2/5');
  });
  it('the last of the five, marked here, is kept for the light on Home', async () => {
    const waits = () =>
      prefStore.getString(PREF_KEYS.goalLight)?.includes('"salat":"2027-02-20"') === true;
    prefStore.remove(PREF_KEYS.goalLight);
    server.prayers = Object.fromEntries(
      ['fajr', 'asr', 'maghrib', 'isha'].map((id) => [id, { status: 'completed' }])
    );
    await open();
    expect(waits()).toBe(false);
    await fireEvent.press(screen.getByLabelText('Dhuhr, Done'));
    await settle();
    expect(waits()).toBe(true);
  });
  it('a guest sees the month, is asked to sign in, and nothing is sent', async () => {
    Object.assign(mockAuth, { status: 'guest', user: null });
    setCacheOwner(null);
    await open();
    await press('ramadan-log');
    await press('ramadan-tarawih');
    expect(api.request).not.toHaveBeenCalled();
    expect(has('ramadan-log')).toBe(true);
    expect(cell(13)).toContain('Today');
  });
  it.each(['en', 'bn'] as const)('has every word (%s), and no sample cards', async (lang) => {
    setLang(lang);
    at('2027-02-28', 19);
    await open();
    const all = JSON.stringify(screen.toJSON());
    expect(all).not.toMatch(/undefined|\{\{|"(ramadan|fasting|salat\w*)\.\w+"/);
    for (const id of ['ramadan-giving', 'ramadan-nafl', 'ramadan-day-offer'])
      expect(has(id)).toBe(false);
  });
});
