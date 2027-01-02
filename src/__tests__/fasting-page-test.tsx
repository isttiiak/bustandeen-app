import { loadZoneLookup, type RamadanWindow } from '@bustandeen/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { applyServerProfile } from '@/features/auth/profile';
import { cautionsToConfirm } from '@/features/fasting/logic/dayRules';
import {
  canComplete,
  debtsOf,
  intentionKept,
  logsByDate,
  openDebts,
  parseOwed,
  qadaNoticeDays,
} from '@/features/fasting/logic/page';
import { FastingSettingsScreen } from '@/features/fasting/screens/FastingSettingsScreen';
import { FastingScreen } from '@/features/fasting/screens/FastingScreen';
import { fastingWrites, resetFastingWritesForTests } from '@/features/fasting/store';
import type { FastingLog, FastingSummary } from '@/features/fasting/types';
import { chooseHijri } from '@/features/hijri/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError, httpError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { appOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';
import { ToastProvider } from '@/ui/Overlays';

// P7-07: the Fasting page on real reads and writes, against a small stand-in for the fasting routes. Days are the
// ones the task names; Umm al-Qura unless a test sets the person's own Hijri choice.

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
  useLocalSearchParams: () => ({}),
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

const summaryOf = (over: Partial<FastingSummary> = {}): FastingSummary => ({
  profile: { qadaOwed: 0, kaffarah: { active: false, targetDays: 60 }, vows: [] },
  qadaCompleted: 0,
  kaffarah: { completed: 0, currentRun: 0, runStale: false },
  stats: {
    total: 41,
    thisMonth: 3,
    last30: 7,
    voluntaryTotal: 0,
    monThuStreak: 0,
    bestMonThuStreak: 0,
  },
  recentLogs: [],
  ...over,
});
const DEBTS = summaryOf({
  profile: {
    qadaOwed: 6,
    kaffarah: { active: true, targetDays: 60 },
    vows: [
      { id: 'v1', title: 'Three for shifa', targetDays: 3, completed: 1 },
      { id: 'v2', title: 'One for the exam', targetDays: 2, completed: 0 },
      { id: 'v3', title: 'Kept already', targetDays: 1, completed: 1 },
    ],
  },
  qadaCompleted: 2,
  kaffarah: { completed: 14, currentRun: 12, runStale: false },
});

type Sent = { method: string; path: string; body: Record<string, unknown> };
/** What the server holds, whether it can be reached, and what it was sent. */
let server: {
  logs: Map<string, FastingLog>;
  summary: FastingSummary;
  cycle: unknown;
  down: boolean;
  refuse: number | null;
  sent: Sent[];
};
const log = (date: string, over: Partial<FastingLog> = {}): FastingLog => ({
  date,
  category: 'voluntary',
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
  if (method !== 'GET') {
    server.sent.push({ method, path, body: opts.body ?? {} });
    if (server.refuse) throw httpError(server.refuse, {}, null);
    const { profile } = server.summary;
    if (path === '/fasting/profile') Object.assign(profile, opts.body);
    else if (path === '/fasting/vows')
      profile.vows.push({
        id: 'new',
        completed: 0,
        ...(opts.body as { title: string; targetDays: number }),
      });
    else if (path.startsWith('/fasting/vows/'))
      profile.vows = profile.vows.filter((v) => !path.endsWith(`/${v.id}`));
    else if (method === 'PUT') server.logs.set(opts.body?.date as string, opts.body as never);
    else server.logs.delete(path.split('date=')[1] ?? '');
    return { ok: true };
  }
  if (path === '/fasting') return { log: server.logs.get(opts.query?.date ?? '') ?? null };
  if (path === '/fasting/summary')
    return structuredClone({ ...server.summary, recentLogs: [...server.logs.values()] });
  if (path === '/fasting/history') return { logs: [...server.logs.values()] };
  if (path === '/cycle/summary') return server.cycle;
  if (path === '/user/prefs') return { ok: true, prefs: {} };
  return {};
}

/** Her own setting for a shared phone, from the website. */
const discreetOn = () =>
  api.request.mockImplementation(async (path: string, opts) =>
    path === '/user/prefs'
      ? { ok: true, prefs: { [PREF_KEYS.discreetMode]: { v: '1', t: 1 } } }
      : respond(path, opts)
  );

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const app = (over?: ReactNode) => (
  <QueryClientProvider client={queryClient()}>
    <ToastProvider>
      <FastingScreen />
      {over}
    </ToastProvider>
  </QueryClientProvider>
);
async function open() {
  await render(app());
  await settle();
}
/** Fasting settings over the page that opened them, as the app has them, then one of the fasts owed. */
async function openSettings(row: 'qada' | 'vows' | 'kaffarah') {
  await press('fasting-settings-open');
  expect(mockPush).toHaveBeenLastCalledWith('/fasting-settings');
  await screen.rerender(app(<FastingSettingsScreen />));
  await settle();
  await press(`fasting-owe-${row}`);
}
/** The app killed and opened again: the server copy and the stores are gone, the phone's database stays. */
async function kill() {
  await screen.unmount();
  forget();
}
function forget() {
  queryClient().clear();
  resetFastingWritesForTests();
  resetAppOutboxForTests();
}
/** What the app does when it starts or is online again (`sync/appOutbox`). */
const sync = () => act(async () => void (await (await appOutbox()).flush()));
const at = (day: string, h = 13, m = 0) => jest.setSystemTime(dhaka(day, h, m));
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
/** Another kind of fast, from the sheet of the one chip. */
const choose = async (debt: string) => {
  await press('fast-type');
  await press(`fast-debt-${debt}`);
};
/** What the chip says: "Qaḍā, 2/6 · 4 left". */
const capsule = () =>
  String(
    screen.getByTestId('fast-type', { includeHiddenElements: true }).props.accessibilityLabel
  ).replace('What kind of fast? ', '');
const has = (id: string) => screen.queryByTestId(id) !== null;
const puts = () => server.sent.filter((s) => s.method === 'PUT').map((s) => s.body);

const TUESDAY = '2026-12-15';
const FRIDAY = '2026-12-18';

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
    summary: summaryOf(),
    cycle: {},
    down: false,
    refuse: null,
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
  at(TUESDAY);
});
afterEach(forget); // the testing library has taken the screen down already

describe('ḥarām days (Bukhārī 1991, Muslim 1141)', () => {
  const noLog = () => {
    expect(has('fast-haram')).toBe(true);
    for (const id of ['fast-log', 'fast-intend', 'fast-type', 'fast-debt-qada'])
      expect(has(id)).toBe(false);
  };
  it('Eid al-Fitr 2027-03-09, announced', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'SA');
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ country: 'SA', hijriYear: 1448, hijriMonth: 10, startDate: '2027-03-09' }])
    );
    server.summary = DEBTS;
    at('2027-03-09');
    await open();
    noLog();
  });
  it.each(['2027-05-17', '2027-05-18', '2027-05-19', '2027-05-20'])(
    '%s with the Hijri date one day behind (Bangladesh)',
    async (day) => {
      chooseHijri(-1);
      at(day);
      await open();
      noLog();
    }
  );
  it('2027-05-20 is an ordinary day by Umm al-Qura', async () => {
    at('2027-05-20');
    await open();
    expect(has('fast-haram')).toBe(false);
    expect(has('fast-log')).toBe(true);
  });
  it('a queued fast the server refuses: the ḥarām card and a calm message, once', async () => {
    // Logged while Umm al-Qura made it an ordinary day; the phone then learns the certain date.
    server.down = true;
    chooseHijri(-1);
    at('2027-05-16');
    // By this choice 16 May is Arafah: a real fast day, so it can be logged.
    await open();
    await press('fast-log');
    expect(has('fast-logged')).toBe(true);
    await kill();
    // The op holds the certain day it was sent with: make it Eid's, as a phone set the other way would send.
    chooseHijri(0);
    await act(async () => {
      await fastingWrites().logFast(log('2027-05-16'));
    });
    server.down = false;
    server.refuse = 400;
    at('2027-05-16', 15);
    await open();
    await sync();
    await waitFor(() => expect(screen.getByText(/so it was not saved/)).toBeTruthy());
    noLog();
    expect(has('fast-logged')).toBe(false);
  });
});

describe('today, before and after Fajr', () => {
  it.each([
    [0, 53, false],
    [6, 0, true],
  ])('%i:%i: "I fasted today" offered: %s', async (h, m, offered) => {
    at(TUESDAY, h, m);
    await open();
    expect(has('fast-log')).toBe(offered);
    // Meaning to fast can be marked either way, once.
    expect(screen.getAllByTestId('fast-intend')).toHaveLength(1);
  });
  it('before Fajr, a day already past can still be logged', async () => {
    at(TUESDAY, 0, 53);
    await open();
    await fireEvent.press(screen.getByLabelText(/Yesterday/));
    await settle();
    expect(has('fast-log')).toBe(true);
  });
});

describe('the caution before a voluntary fast', () => {
  it('Arafah on a Saturday that may be Eid: not suggested, and no warning about a lone Saturday', async () => {
    at('2027-05-15');
    await open();
    expect(has('recommended-arafah')).toBe(false);
    await press('fast-log');
    expect(has('fast-caution')).toBe(false);
  });
  it('a Friday alone asks, and logs on yes', async () => {
    at(FRIDAY);
    await open();
    await press('fast-log');
    expect(has('fast-caution')).toBe(true);
    expect(puts()).toEqual([]);
    await fireEvent.press(screen.getByText('Log anyway'));
    await settle();
    expect(puts()).toMatchObject([
      { date: FRIDAY, category: 'voluntary', voluntaryKind: 'general', status: 'completed' },
    ]);
    expect(has('fast-logged')).toBe(true);
  });
  it('a Friday next to an intended Thursday does not ask', async () => {
    server.logs.set('2026-12-17', log('2026-12-17', { status: 'intended' }));
    at(FRIDAY);
    await open();
    await press('fast-log');
    expect(puts()).toHaveLength(1);
  });
  it('an owed fast on a Friday does not ask', async () => {
    server.summary = DEBTS;
    at(FRIDAY);
    await open();
    await choose('qada');
    await press('fast-log');
    expect(puts()).toMatchObject([{ category: 'qada' }]);
    expect(puts()[0]).not.toHaveProperty('voluntaryKind');
  });
  it('an owed fast is chosen for its own day only: the next one starts from its own fast (owner, 2026-12-30)', async () => {
    server.summary = DEBTS;
    at(FRIDAY);
    await open();
    await choose('qada');
    await press('fast-day-2026-12-17');
    await press('fast-log');
    expect(puts()).toMatchObject([
      { date: '2026-12-17', category: 'voluntary', voluntaryKind: 'mon_thu' },
    ]);
  });
  it('an owed fast on a Friday that becomes a sunnah fast asks first', async () => {
    server.logs.set(FRIDAY, log(FRIDAY, { category: 'qada', voluntaryKind: undefined }));
    at(FRIDAY);
    await open();
    await press('fast-edit');
    await press('fast-kind-general');
    expect(has('fast-caution')).toBe(true);
    expect(puts()).toEqual([]);
    await fireEvent.press(screen.getByText('Log anyway'));
    await settle();
    expect(puts()).toMatchObject([
      { date: FRIDAY, category: 'voluntary', voluntaryKind: 'general', status: 'completed' },
    ]);
  });
  it('30 Shaʿbān always asks, even beside another fast', async () => {
    server.logs.set('2027-02-07', log('2027-02-07'));
    chooseHijri(-1);
    at('2027-02-08');
    await open();
    await press('fast-log');
    expect(has('fast-caution')).toBe(true);
    expect(puts()).toEqual([]);
  });
  it('rules (web requestLog)', () => {
    const friday = { cautions: ['friday_alone' as const], recommended: [] };
    const on = (r: 'arafah' | 'ashura' | 'ayyam_bid' | 'muharram') =>
      cautionsToConfirm({ ...friday, recommended: [r] }, 'voluntary', undefined, undefined);
    expect([on('arafah'), on('ashura'), on('ayyam_bid')]).toEqual([[], [], []]);
    expect(on('muharram')).toEqual(['friday_alone']);
    expect(cautionsToConfirm(friday, 'voluntary', 'broken', undefined)).toEqual(['friday_alone']);
    expect(cautionsToConfirm(friday, 'voluntary', undefined, 'intended')).toEqual([]);
  });
});

describe('logging, changing and clearing', () => {
  it('a Monday opens on its sunnah fast and carries its own Hijri day', async () => {
    at('2026-12-21');
    await open();
    await press('fast-log');
    expect(puts()).toMatchObject([
      {
        date: '2026-12-21',
        voluntaryKind: 'mon_thu',
        hijriDay: { year: 1448, month: 7, day: 12 },
      },
    ]);
  });
  it('a broken fast keeps its type and its vow', async () => {
    server.summary = DEBTS;
    server.logs.set(
      TUESDAY,
      log(TUESDAY, { category: 'nadhr', voluntaryKind: undefined, vowId: 'v2' })
    );
    await open();
    expect(screen.getAllByText('One for the exam').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('I broke the fast'));
    await settle();
    expect(puts()).toMatchObject([{ category: 'nadhr', vowId: 'v2', status: 'broken' }]);
  });
  it('offers only the kinds the day can be, and an earlier fast can be given another', async () => {
    server.logs.set(
      '2026-12-11',
      log('2026-12-11', { category: 'voluntary', voluntaryKind: 'general' })
    );
    await open();
    await press('fast-type');
    for (const kind of ['arafah', 'ashura', 'shawwal_six', 'dhul_hijjah', 'shaban'])
      expect(has(`fast-kind-${kind}`)).toBe(false);
    for (const kind of ['general', 'dawud']) expect(has(`fast-kind-${kind}`)).toBe(true);
    await press('fast-kind-general');
    await press('fast-day-2026-12-11');
    await press('fast-edit');
    await press('fast-kind-dawud');
    expect(puts()).toMatchObject([
      { date: '2026-12-11', category: 'voluntary', voluntaryKind: 'dawud', status: 'completed' },
    ]);
  });
  it('tomorrow takes an intention only', async () => {
    await open();
    await press('fast-day-2026-12-16');
    expect(has('fast-log')).toBe(false);
    await press('fast-intend');
    expect(puts()).toMatchObject([{ date: '2026-12-16', status: 'intended' }]);
    expect(screen.queryByText('I broke the fast')).toBeNull();
  });
  it('offline: a log, a change and a clear each survive an app kill, and only the last is sent', async () => {
    server.down = true;
    // Started without a connection, the server has not confirmed the sign-in: the taps are kept all the same.
    mockAuth.verified = false;
    await open();
    await press('fast-log');
    expect(has('fast-waiting')).toBe(true);
    await kill();
    await open();
    expect(has('fast-logged')).toBe(true);
    await fireEvent.press(screen.getByText('I broke the fast'));
    await settle();
    await kill();
    await open();
    expect(screen.getByText('Fast broken')).toBeTruthy();
    await press('fast-edit');
    await press('fast-remove');
    await kill();
    await open();
    expect(has('fast-open')).toBe(true);
    await kill();
    server.down = false;
    // What waited an hour ago may be tried again.
    at(TUESDAY, 15);
    await open();
    await sync();
    expect(server.sent).toEqual([]); // nothing goes out before the sign-in is confirmed
    mockAuth.verified = true;
    await sync();
    expect(server.sent.map((s) => s.method)).toEqual(['DELETE']);
  });
  it('a refused change is taken back and said once', async () => {
    server.refuse = 422;
    await open();
    await press('fast-log');
    await waitFor(() => expect(screen.getByText(/Could not save your fast/)).toBeTruthy());
    expect(has('fast-open')).toBe(true);
  });
  it('a guest is asked to sign in and nothing is sent', async () => {
    Object.assign(mockAuth, { status: 'signed_out', user: null });
    setCacheOwner(null);
    await open();
    await press('fast-log');
    expect(screen.getByText('Sign in to save your fasts.')).toBeTruthy();
    expect(api.request).not.toHaveBeenCalled();
  });
});

describe("today's intention is counted at Maghrib (Dhaka 2026-12-15, about 17:15)", () => {
  const intend = () => server.logs.set(TUESDAY, log(TUESDAY, { status: 'intended' }));
  it('before Maghrib it waits, with no "I completed it!"', async () => {
    intend();
    at(TUESDAY, 17, 0);
    await open();
    expect(puts()).toEqual([]);
    expect(has('fast-complete')).toBe(false);
  });
  it('counted by the app it has no light; said by the person it has', async () => {
    const lights = () =>
      ['fast-sunset', 'card-light'].map(
        (id) => screen.queryAllByTestId(id, { includeHiddenElements: true }).length
      );
    intend();
    at(TUESDAY, 18, 0);
    await open();
    await press(`fast-day-${TUESDAY}`);
    expect(has('fast-logged')).toBe(true);
    expect(lights()).toEqual([0, 0]);
    await press('fast-day-2026-12-14');
    await press('fast-log');
    expect(lights()).toEqual([1, 1]);
    await press(`fast-day-${TUESDAY}`); // another day in the same moment
    expect(lights()).toEqual([0, 0]);
  });
  it('after Maghrib it is counted once, on the same date', async () => {
    intend();
    at(TUESDAY, 18, 0);
    await open();
    expect(puts()).toMatchObject([{ date: TUESDAY, status: 'completed' }]);
    expect(puts()).toHaveLength(1);
  });
  it('a copy read before Maghrib is not trusted: a fast broken or removed elsewhere stays so', async () => {
    for (const elsewhere of ['broken', null] as const) {
      intend();
      at(TUESDAY, 17, 0);
      await open();
      await screen.unmount();
      if (elsewhere) server.logs.set(TUESDAY, log(TUESDAY, { status: elsewhere }));
      else server.logs.delete(TUESDAY);
      at(TUESDAY, 18, 0);
      await open();
      expect(puts()).toEqual([]);
      expect(server.logs.get(TUESDAY)?.status ?? null).toBe(elsewhere);
      await kill();
    }
  });
  it('offline it waits, and "I completed it!" is offered', async () => {
    intend();
    at(TUESDAY, 17, 0);
    await open();
    await screen.unmount();
    server.down = true;
    at(TUESDAY, 18, 0);
    await open();
    await press('fast-today-waits');
    expect(has('fast-waiting')).toBe(false);
    expect(has('fast-complete')).toBe(true);
  });
  it('after Maghrib the page opens on the next fast; the one that ended is changed in its own sheet', async () => {
    server.logs.set(TUESDAY, log(TUESDAY));
    at(TUESDAY, 18, 0);
    await open();
    expect(has('fast-today-waits')).toBe(false);
    expect(has('fast-log')).toBe(false);
    await press('fast-intend');
    expect(puts()).toMatchObject([{ date: '2026-12-16', status: 'intended' }]);
    server.sent.length = 0;
    await press(`fast-day-${TUESDAY}`);
    expect(screen.queryByText('I broke the fast')).toBeNull();
    await press('fast-edit');
    await press('fast-status-broken');
    expect(puts()).toMatchObject([{ date: TUESDAY, status: 'broken' }]);
  });
  it('without a place the person says so', async () => {
    clearPlace();
    intend();
    at(TUESDAY, 18, 0);
    await open();
    expect(puts()).toEqual([]);
    expect(has('fast-complete')).toBe(true);
  });
  it('not on the day her period ends either: she says so herself', async () => {
    applyServerProfile('u1', { gender: 'female' });
    server.cycle = {
      active: null,
      logs: [{ startDate: '2026-12-10', endDate: TUESDAY }],
      partialDays: [],
    };
    intend();
    at(TUESDAY, 18, 0);
    await open();
    expect(puts()).toEqual([]);
    await press('fast-today-waits');
    await press('fast-complete');
    expect(puts()).toMatchObject([{ status: 'completed' }]);
  });
  it('a copy of her days read before Maghrib is not trusted: a period noted since takes the fast', async () => {
    applyServerProfile('u1', { gender: 'female' });
    server.cycle = { active: null, logs: [], excusedDays: [], fastEpisodes: [] };
    intend();
    at(TUESDAY, 14, 0);
    await open();
    await screen.unmount();
    // On the website, in the afternoon. The log answers before her days do.
    server.cycle = {
      active: { startDate: TUESDAY, beyondMax: false, lastExcusedDay: null },
      logs: [{ startDate: TUESDAY }],
      excusedDays: [{ date: TUESDAY, excused: ['asr', 'maghrib', 'isha'] }],
      fastEpisodes: [{ from: TUESDAY, to: null }],
    };
    api.request.mockImplementation(async (path: string, opts) => {
      if (path === '/cycle/summary') await new Promise((r) => setTimeout(r, 60));
      return respond(path, opts);
    });
    at(TUESDAY, 18, 0);
    await open();
    expect(puts()).toEqual([]);
    await act(async () => void (await new Promise((r) => setTimeout(r, 100))));
    expect(has('excused-fast')).toBe(true);
    expect(puts()).toEqual([]);
  });
  it.each([
    ['not on her last excused day', TUESDAY, 0],
    ['but on the day after it', '2026-12-14', 1],
  ])('%s', async (_, lastExcusedDay, sent) => {
    applyServerProfile('u1', { gender: 'female' });
    server.cycle = {
      active: { startDate: '2026-12-02', beyondMax: true, lastExcusedDay },
      logs: [{ startDate: '2026-12-02' }],
      excusedDays: [],
      fastEpisodes: [{ from: '2026-12-02', to: lastExcusedDay }],
    };
    intend();
    at(TUESDAY, 18, 0);
    await open();
    await settle();
    expect(puts()).toHaveLength(sent);
  });
  it('never on her days, and not before they are known', async () => {
    applyServerProfile('u1', { gender: 'female' });
    server.cycle = {
      active: { startDate: TUESDAY },
      logs: [{ startDate: TUESDAY }],
      partialDays: [],
    };
    intend();
    at(TUESDAY, 18, 0);
    await open();
    expect(has('excused-fast')).toBe(true);
    expect(puts()).toEqual([]);
    await kill();
    api.request.mockImplementation(async (path: string, opts) => {
      if (path === '/cycle/summary') throw new ApiError({ kind: 'network' });
      return respond(path, opts);
    });
    await open();
    expect(puts()).toEqual([]);
  });
});

describe('the end of Ramadan, before the moon is announced (Umm al-Qura: 9 March is the 30th or Eid)', () => {
  const nothingToLog = () => {
    for (const id of ['fast-haram', 'fast-log', 'fast-intend', 'fast-type', 'fast-debt-qada'])
      expect(has(id)).toBe(false);
  };
  it('the possible 30th: both named, the Ramadan page offered, nothing to log here', async () => {
    server.summary = DEBTS;
    at('2027-03-09');
    await open();
    expect(screen.getByText(/30th fast or Eid/)).toBeTruthy();
    expect(screen.getByText('30 Ramaḍān or 1 Shawwāl 1448 AH')).toBeTruthy();
    expect(has('open-ramadan')).toBe(true);
    nothingToLog();
    // Tomorrow may be Eid: no Shawwāl fast is offered for it.
    await press('fast-day-2027-03-10');
    expect(has('fast-open-day')).toBe(true);
    expect(has('recommended-shawwal_six')).toBe(false);
    nothingToLog();
  });
  it('the evening before it speaks of tomorrow, not of today', async () => {
    at('2027-03-08', 20);
    await open();
    await press('fast-day-2027-03-09');
    expect(screen.getByText(/may also end on the 29th/)).toBeTruthy();
    expect(screen.queryByText(/^Today is/)).toBeNull();
    nothingToLog();
  });
  it('a day that may have been Eid can be logged once it is over', async () => {
    at('2027-03-10');
    await open();
    expect(screen.getByText(/may be Eid al-Fiṭr/)).toBeTruthy();
    nothingToLog();
    await kill();
    at('2027-03-11');
    await open();
    await press('fast-day-2027-03-10');
    expect(has('fast-log')).toBe(true);
    expect(has('recommended-shawwal_six')).toBe(false);
  });
  it('no moon records: 11 March can be logged, but no sunnah fast is suggested, as it may be Eid here', async () => {
    at('2027-03-11');
    await open();
    expect(has('fast-log')).toBe(true);
    for (const id of ['recommended-shawwal_six', 'recommended-mon_thu'])
      expect(has(id)).toBe(false);
  });
  it('an intention on a day that may be Eid is not counted by itself at Maghrib', async () => {
    server.logs.set('2027-03-10', log('2027-03-10', { status: 'intended' }));
    at('2027-03-10', 20);
    await open();
    await sync();
    expect(server.logs.get('2027-03-10')).toMatchObject({ status: 'intended' });
  });
});

describe('a fast logged before the moon was announced', () => {
  it('can be taken off a day that became Eid', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'SA');
    server.logs.set('2027-03-09', log('2027-03-09', { status: 'intended' }));
    at('2027-03-09', 9);
    await open();
    expect(has('fast-log')).toBe(false);
    await press('fast-remove');
    expect(server.logs.has('2027-03-09')).toBe(false);
    expect(has('fast-remove')).toBe(false);
  });
  it('the summary leaves out the announced Eid days, never a forecast or the own adjustment', async () => {
    const start = (hijriMonth: number, startDate: string) => ({
      country: 'BD',
      hijriYear: 1448,
      hijriMonth,
      startDate,
    });
    const asked = () =>
      (api.request.mock.calls as [string, { query?: Record<string, string> }][])
        .filter(([path]) => path === '/fasting/summary')
        .map(([, opts]) => (opts.query ? (opts.query.haram ?? 'none') : 'no query'));
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    // Ramaḍān alone is announced: its Eid is a forecast.
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([start(9, '2027-02-09')]));
    at('2027-05-25');
    await open();
    expect(new Set(asked())).toEqual(new Set(['none']));
    await kill();

    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([start(9, '2027-02-09'), start(10, '2027-03-11'), start(12, '2027-05-08')])
    );
    api.request.mockClear();
    await open();
    const days = '2027-03-11,2027-05-17,2027-05-18,2027-05-19,2027-05-20';
    expect(new Set(asked())).toEqual(new Set([days]));

    // The person picks their own date while the page is open: read again, now without them.
    api.request.mockClear();
    await act(async () => chooseHijri(1));
    await settle();
    expect(asked()).toEqual(['none']);
  });
  it("never sends the days of the person's own answer", async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    prefStore.setString(
      PREF_KEYS.hijriAnswers,
      JSON.stringify([{ country: 'GB', year: 1448, month: 10, start: '2027-03-10' }])
    );
    at('2027-05-25');
    await open();
    const sent = JSON.stringify(api.request.mock.calls);
    expect(sent).toContain('/fasting/summary');
    expect(sent).not.toContain('2027-03-10');
    prefStore.remove(PREF_KEYS.hijriAnswers);
  });
});

describe('her Rayhanah days', () => {
  beforeEach(() => {
    applyServerProfile('u1', { gender: 'female' });
    server.cycle = {
      active: { startDate: '2026-12-14' },
      logs: [{ startDate: '2026-12-14' }, { startDate: '2026-12-10', endDate: '2026-12-11' }],
      partialDays: [],
    };
  });
  it('today and tomorrow say one word, with nothing to log, never "missed" and no reason', async () => {
    await open();
    for (const day of [TUESDAY, '2026-12-16']) {
      await press(`fast-day-${day}`);
      expect(has('excused-fast')).toBe(true);
      for (const id of ['fast-log', 'fast-intend', 'fasting-arch']) expect(has(id)).toBe(false);
      expect(screen.queryByText(/missed|period|You are excused|make up/i)).toBeNull();
    }
    await press('fast-day-2026-12-13');
    expect(has('excused-fast')).toBe(false);
  });
  it('a past day of hers is excused, but a fast kept on it can still be removed', async () => {
    server.logs.set('2026-12-11', log('2026-12-11'));
    await open();
    await press('fast-day-2026-12-10');
    expect(has('excused-fast')).toBe(true);
    await press('fast-day-2026-12-11');
    await press('fast-edit');
    expect(has('fast-remove')).toBe(true);
  });
  it('after her last excused day a fast is open again, although the period goes on', async () => {
    server.cycle = {
      active: { startDate: '2026-12-02', beyondMax: true, lastExcusedDay: '2026-12-13' },
      logs: [{ startDate: '2026-12-02' }],
      fastEpisodes: [{ from: '2026-12-02', to: '2026-12-13' }],
    };
    await open();
    expect(has('excused-fast')).toBe(false);
    expect(has('fast-log')).toBe(true);
    await press('fast-day-2026-12-13');
    expect(has('excused-fast')).toBe(true);
    expect(screen.queryByText(/last excused day/)).toBeNull();
  });
  it('a period that began after Maghrib leaves that day its fast, which is not counted by itself', async () => {
    server.cycle = {
      active: { startDate: TUESDAY, beyondMax: false, lastExcusedDay: null },
      logs: [{ startDate: TUESDAY }],
      excusedDays: [{ date: TUESDAY, excused: ['isha'] }],
      fastEpisodes: [{ from: '2026-12-16', to: null }],
    };
    server.logs.set(TUESDAY, log(TUESDAY, { status: 'intended' }));
    at(TUESDAY, 20);
    await open();
    expect(puts()).toEqual([]);
    await press('fast-today-waits');
    expect(has('excused-fast')).toBe(false);
    await press('fast-complete');
    expect(puts()).toMatchObject([{ status: 'completed' }]);
  });

  describe('past the longest days, before she chose', () => {
    beforeEach(() => {
      server.cycle = {
        active: { startDate: '2026-12-02', beyondMax: true, lastExcusedDay: null },
        logs: [{ startDate: '2026-12-02' }],
        fastEpisodes: [{ from: '2026-12-02', to: null }],
      };
    });
    it('the question waits on her own page only', async () => {
      await open();
      expect(has('excused-fast')).toBe(true);
      expect(screen.queryByText(/last excused day/)).toBeNull();
    });
    it('never in discreet mode', async () => {
      discreetOn();
      await open();
      expect(has('fasting-plain')).toBe(true);
      expect(has('excused-fast')).toBe(false);
    });
  });
});

describe('her fasts to make up: the entered number and her days of Ramadan (web `fastsToMakeUp`)', () => {
  const madeUp = [1, 2, 3, 4, 5].map((n) => `2027-04-0${n}`);
  beforeEach(() => {
    applyServerProfile('u1', { gender: 'female' });
    // Ramadan 1448 is 8 February to 8 March by Umm al-Qura: seven of its days.
    server.cycle = {
      active: null,
      logs: [],
      fastEpisodes: [{ from: '2027-02-15', to: '2027-02-21' }],
    };
    server.summary = summaryOf({
      profile: { qadaOwed: 3, kaffarah: { active: false, targetDays: 60 }, vows: [] },
      qadaCompleted: 5,
      qadaDates: madeUp,
    });
    at('2027-04-10');
  });
  /** Opens the page with qada chosen: its count stands on the chip. */
  const openQada = async () => {
    await open();
    await choose('qada');
  };

  it('3 entered, 7 from her periods, 5 made up: 5 left', async () => {
    await openQada();
    expect(capsule()).toBe('Qaḍā, 5/10 · 5 left');
    await openSettings('qada');
    expect(screen.getByText('5 made up, 5 left')).toBeTruthy();
    expect(screen.getByText(/^Enter only your other fasts here\. 7 more/)).toBeTruthy();
    // Only the number she entered is edited.
    expect(screen.getByTestId('qada-input').props.value).toBe('3');
    await press('qada-more');
    expect(screen.getByText('5 made up, 6 left')).toBeTruthy();
    await press('qada-save');
    expect(server.sent.map((r) => r.body)).toEqual([{ qadaOwed: 4 }]);
  });
  it('without an entered number her days alone are shown', async () => {
    server.summary = summaryOf();
    await openQada();
    expect(capsule()).toBe('Qaḍā, 0/7 · 7 left');
  });
  it.each([
    ['before the profile is on the phone', () => prefStore.remove(PREF_KEYS.profile)],
    [
      'when her discreet setting cannot be read',
      () =>
        api.request.mockImplementation(async (path: string, opts) => {
          if (path === '/user/prefs') throw new ApiError({ kind: 'network' });
          return respond(path, opts);
        }),
    ],
  ])('%s no number is shown', async (_, arrange) => {
    arrange();
    await openQada();
    expect(capsule()).toBe('Qaḍā, -');
  });
  // Ramadan is 8 February to 8 March by Umm al-Qura; -1 moves both ends a day later, -2 two days.
  it.each([
    ['first', { from: '2027-02-05', to: '2027-02-10' }, [3, 2, 1]],
    ['last', { from: '2027-03-04', to: '2027-03-12' }, [5, 6, 7]],
  ])('a period over the %s day follows her own Hijri choice, at once', async (_, ep, left) => {
    server.cycle = { active: null, logs: [], fastEpisodes: [ep] };
    server.summary = summaryOf();
    await openQada();
    expect(capsule()).toBe(`Qaḍā, 0/${left[0]} · ${left[0]} left`);
    for (const days of [1, 2]) {
      await act(async () => chooseHijri(-days));
      await settle();
      expect(capsule()).toBe(`Qaḍā, 0/${left[days]} · ${left[days]} left`);
    }
  });
  it('until her days are read no number is shown, never a smaller one', async () => {
    api.request.mockImplementation(async (path: string, opts) => {
      if (path === '/cycle/summary') throw new ApiError({ kind: 'network' });
      return respond(path, opts);
    });
    await openQada();
    expect(capsule()).toBe('Qaḍā, -');
    expect(screen.queryByText(/\d left/)).toBeNull();
    await openSettings('qada');
    expect(screen.getByText('- made up, - left')).toBeTruthy();
  });
  it('discreet mode leaves out a running period and never names her days', async () => {
    discreetOn();
    server.cycle = {
      active: { startDate: '2027-02-15', beyondMax: false, lastExcusedDay: null },
      logs: [{ startDate: '2027-02-15' }],
      fastEpisodes: [{ from: '2027-02-15', to: null }],
    };
    server.summary = summaryOf({
      profile: { qadaOwed: 3, kaffarah: { active: false, targetDays: 60 }, vows: [] },
    });
    at('2027-02-17');
    await open();
    await openSettings('qada');
    expect(screen.getByText('0 made up, 3 left')).toBeTruthy();
    expect(has('qada-from-periods')).toBe(false);
    expect(screen.queryByText(/rayhanah/i)).toBeNull();
  });
  it("a brother's number is the entered one, whatever the server sends", async () => {
    applyServerProfile('u1', { gender: 'male' });
    server.summary.profile.qadaOwed = 8;
    await openQada();
    expect(capsule()).toBe('Qaḍā, 5/8 · 3 left');
  });
});

describe('what is owed', () => {
  it('one chip says what is chosen and its count; the rest is in its sheet, vows before kaffarah, a kept vow left out', async () => {
    server.summary = DEBTS;
    await open();
    expect(has('fast-debt-qada')).toBe(false);
    expect(capsule()).not.toMatch(/Qaḍā/);
    await press('fast-type');
    expect(screen.getAllByTestId(/^fast-debt-/).map((o) => o.props.testID)).toEqual([
      'fast-debt-qada',
      'fast-debt-vow-v1',
      'fast-debt-vow-v2',
      'fast-debt-kaffarah',
    ]);
    await press('fast-debt-qada');
    expect(capsule()).toBe('Qaḍā, 2/6 · 4 left');
    await choose('kaffarah');
    expect(capsule()).toBe('Kaffārah, 12/60 · 48 left');
    await choose('vow-v1');
    expect(capsule()).toBe('Three for shifa, 1/3 · 2 left');
    expect(screen.getByLabelText('Qada left: 4')).toBeTruthy();
    expect(screen.getByLabelText('This month: 3')).toBeTruthy();
    expect(has('kaffarah-broken')).toBe(false);
  });
  it('each vow is logged as itself', async () => {
    server.summary = DEBTS;
    await open();
    await choose('vow-v2');
    await press('fast-log');
    expect(puts()).toMatchObject([{ category: 'nadhr', vowId: 'v2' }]);
  });
  it('a stale kaffarah run is said', async () => {
    server.summary = { ...DEBTS, kaffarah: { completed: 14, currentRun: 0, runStale: true } };
    await open();
    expect(has('kaffarah-broken')).toBe(true);
  });
  it('the make-up notice: 30 days before Ramadan yes, 31 no', async () => {
    server.summary = DEBTS;
    at('2027-01-09'); // Ramadan 1448 begins 2027-02-08 by Umm al-Qura
    await open();
    expect(has('qada-notice')).toBe(true);
    await kill();
    at('2027-01-08');
    await open();
    expect(has('qada-notice')).toBe(false);
  });
  it('the owed count is saved on the server, in Bangla digits too', async () => {
    server.summary = structuredClone(DEBTS);
    await open();
    await choose('qada');
    await openSettings('qada');
    await fireEvent.changeText(screen.getByTestId('qada-input'), '১২');
    await press('qada-save');
    expect(server.sent).toEqual([
      { method: 'PATCH', path: '/fasting/profile', body: { qadaOwed: 12 } },
    ]);
    await waitFor(() => expect(capsule()).toBe('Qaḍā, 2/12 · 10 left'));
  });
  it('offline the owed count says so and keeps nothing', async () => {
    server.summary = structuredClone(DEBTS);
    await open();
    server.down = true;
    await openSettings('qada');
    await press('qada-more');
    await press('qada-save');
    expect(screen.getByText("You're offline. Connect and try again.")).toBeTruthy();
    server.down = false;
    await settle();
    expect(server.sent).toEqual([]);
  });
});

describe('setting up kaffarah and vows', () => {
  const summary = (over: Partial<FastingSummary> = {}) => {
    server.summary = structuredClone({ ...DEBTS, ...over });
  };
  const settings = async (row: 'vows' | 'kaffarah') => {
    await open();
    await openSettings(row);
  };

  it('a kaffarah is off until the person starts it, with the days they chose', async () => {
    server.summary = summaryOf();
    await settings('kaffarah');
    expect(has('kaffarah-stop')).toBe(false);
    // Nothing is chosen for them.
    expect(has('kaffarah-first')).toBe(false);
    await press('kaffarah-save');
    expect(server.sent).toEqual([]);
    await press('kaffarah-60');
    await press('kaffarah-save');
    expect(server.sent).toEqual([
      {
        method: 'PATCH',
        path: '/fasting/profile',
        body: { kaffarah: { active: true, targetDays: 60, startDate: TUESDAY } },
      },
    ]);
    await waitFor(() => expect(screen.getByText('0 of 60 days in a row')).toBeTruthy());
  });
  it('the 3 days of an oath: feeding comes first, and "in a row" is not said as a rule', async () => {
    server.summary = summaryOf();
    await settings('kaffarah');
    await press('kaffarah-3');
    expect(screen.getByText(/feeding or clothing ten poor people comes first/)).toBeTruthy();
    expect(
      screen.getByText('Scholars differ on this. Follow the scholars you trust.')
    ).toBeTruthy();
    await press('kaffarah-save');
    expect(server.sent[0]?.body).toEqual({
      kaffarah: { active: true, targetDays: 3, startDate: TUESDAY, oathCount: 'in_a_row' },
    });
    await waitFor(() => expect(screen.getByText('0 of 3 days')).toBeTruthy());
    expect(screen.getByText('Counted in a row.')).toBeTruthy();
  });
  it('the 3 days may be apart, from a first day the person picks, never a later one', async () => {
    server.summary = summaryOf();
    await settings('kaffarah');
    await press('kaffarah-3');
    await press('kaffarah-apart');
    await press('kaffarah-first');
    expect(screen.getByTestId('kaffarah-first-2026-12-16')).toBeDisabled();
    await press('kaffarah-first-2026-12-10');
    await press('kaffarah-save');
    expect(server.sent[0]?.body).toEqual({
      kaffarah: { active: true, targetDays: 3, startDate: '2026-12-10', oathCount: 'apart' },
    });
    await waitFor(() =>
      expect(screen.getByText(/^Days may be apart, counted from 10 Dec 2026/)).toBeTruthy()
    );
  });
  it('a kaffarah begun in an older app: its first day is suggested from the log', async () => {
    summary({
      kaffarah: { completed: 14, currentRun: 12, runStale: false, runStart: '2026-12-03' },
    });
    await settings('kaffarah');
    await press('kaffarah-change');
    expect(screen.getByText(/This date is suggested from the fasts you logged/)).toBeTruthy();
    await press('kaffarah-save');
    expect(server.sent[0]?.body).toEqual({
      kaffarah: { active: true, targetDays: 60, startDate: '2026-12-03' },
    });
  });
  it('a finished one without a first day: the person confirms the date, nothing is sent before (G10)', async () => {
    // 60 of 60 kept, then a day without a fast: the server says 0 and "broken".
    summary({
      kaffarah: { completed: 60, currentRun: 0, runStale: true, runStart: '2026-10-15' },
    });
    await open();
    expect(has('kaffarah-broken')).toBe(false);
    await press('kaffarah-no-first-line');
    expect(mockPush).toHaveBeenLastCalledWith('/fasting-settings');
    await openSettings('kaffarah');
    expect(has('kaffarah-no-first')).toBe(true);
    // On the page and in its settings, which stands over it here.
    expect(screen.getAllByText(/^This kaffarah has no first day yet/)).toHaveLength(2);
    expect(screen.getByText(/This date is suggested from the fasts you logged/)).toBeTruthy();
    expect(server.sent).toEqual([]);
    await press('kaffarah-first-save');
    expect(server.sent).toEqual([
      {
        method: 'PATCH',
        path: '/fasting/profile',
        body: { kaffarah: { active: true, targetDays: 60, startDate: '2026-10-15' } },
      },
    ]);
    await waitFor(() => expect(has('kaffarah-no-first')).toBe(false));
  });
  it('the suggested first day can be changed, and an oath keeps how its days are counted', async () => {
    summary({
      profile: {
        qadaOwed: 0,
        kaffarah: { active: true, targetDays: 3, oathCount: 'in_a_row' },
        vows: [],
      },
      kaffarah: { completed: 2, currentRun: 2, runStale: false, runStart: '2026-12-13' },
    });
    await settings('kaffarah');
    await press('kaffarah-first');
    await press('kaffarah-first-2026-12-14');
    await press('kaffarah-first-save');
    expect(server.sent[0]?.body).toEqual({
      kaffarah: { active: true, targetDays: 3, startDate: '2026-12-14', oathCount: 'in_a_row' },
    });
  });
  it.each([
    ['it has one', { startDate: '2026-12-03' }, '2026-12-03'],
    ['no fast is logged for it', {}, null],
  ])('the first day is not asked for when %s', async (_, more, runStart) => {
    summary({
      profile: { qadaOwed: 0, kaffarah: { active: true, targetDays: 60, ...more }, vows: [] },
      kaffarah: { completed: 1, currentRun: 0, runStale: true, runStart },
    });
    await open();
    expect(has('kaffarah-no-first-line')).toBe(false);
    expect(has('kaffarah-broken')).toBe(true);
    await openSettings('kaffarah');
    expect(has('kaffarah-no-first')).toBe(false);
  });
  it('a gap in the 3 days is said without ruling', async () => {
    summary({
      profile: { qadaOwed: 0, kaffarah: { active: true, targetDays: 3 }, vows: [] },
      kaffarah: { completed: 1, currentRun: 0, runStale: true },
    });
    await open();
    expect(screen.getByText(/^There is a gap between your kaffarah fasts/)).toBeTruthy();
    expect(screen.queryByText(/must be consecutive/)).toBeNull();
  });
  it('it can be changed and stopped; the days chosen are kept', async () => {
    summary();
    await settings('kaffarah');
    expect(screen.getByText('12 of 60 days in a row')).toBeTruthy();
    expect(screen.getByText('48 to go. 14 kept in all.')).toBeTruthy();
    await press('kaffarah-change');
    await press('kaffarah-cancel');
    await press('kaffarah-stop');
    expect(server.sent.map((r) => r.body)).toEqual([
      { kaffarah: { active: false, targetDays: 60 } },
    ]);
    await waitFor(() => expect(has('kaffarah-save')).toBe(true));
  });
  it('a vow is added with its name and days, in Bangla digits too', async () => {
    server.summary = summaryOf();
    await settings('vows');
    await press('vow-add');
    await fireEvent.changeText(screen.getByTestId('vow-title'), '  For recovery ');
    await press('vow-save');
    expect(server.sent).toEqual([]);
    await fireEvent.changeText(screen.getByTestId('vow-days-input'), '৩');
    await press('vow-save');
    expect(server.sent).toEqual([
      { method: 'POST', path: '/fasting/vows', body: { title: 'For recovery', targetDays: 3 } },
    ]);
    await waitFor(() => expect(screen.getByText('0 of 3 kept, 3 left')).toBeTruthy());
    expect(has('vow-title')).toBe(false);
  });
  it('a vow is deleted only after the question', async () => {
    summary();
    await settings('vows');
    await press('vow-delete-v1');
    expect(server.sent).toEqual([]);
    await press('vow-delete-yes');
    expect(server.sent).toEqual([{ method: 'DELETE', path: '/fasting/vows/v1', body: {} }]);
    await waitFor(() => expect(has('vow-delete-v1')).toBe(false));
    expect(has('vow-delete-v2')).toBe(true);
  });
  it('offline nothing is kept for later, and it says so', async () => {
    server.summary = summaryOf();
    await settings('kaffarah');
    server.down = true;
    await press('kaffarah-60');
    await press('kaffarah-save');
    expect(screen.getByText("You're offline. Connect and try again.")).toBeTruthy();
    server.down = false;
    await settle();
    expect(server.sent).toEqual([]);
  });
});

describe('page rules', () => {
  const intended = log(TUESDAY, { status: 'intended' });
  const maghrib = dhaka(TUESDAY, 17, 15);
  it('an intention is kept only today, after Maghrib', () => {
    expect(intentionKept(intended, TUESDAY, maghrib, dhaka(TUESDAY, 17, 15))).toBe(false);
    expect(intentionKept(intended, TUESDAY, maghrib, dhaka(TUESDAY, 17, 16))).toBe(true);
    expect(intentionKept(intended, '2026-12-16', maghrib, dhaka(TUESDAY, 23))).toBe(false);
    expect(intentionKept(log(TUESDAY), TUESDAY, maghrib, dhaka(TUESDAY, 23))).toBe(false);
  });
  it('"I completed it!" for a past day, never for tomorrow', () => {
    expect(canComplete(intended, '2026-12-16', null, maghrib)).toBe(true);
    expect(canComplete(intended, '2026-12-14', null, maghrib)).toBe(false);
  });
  it('the notice needs qada left and Ramadan 1 to 30 days away', () => {
    const w = (daysUntil: number, active = false) => ({ daysUntil, active }) as RamadanWindow;
    expect([1, 30, 31, 0].map((n) => qadaNoticeDays(w(n), 2))).toEqual([1, 30, null, null]);
    expect(qadaNoticeDays(w(10), 0)).toBeNull();
    expect(qadaNoticeDays(w(10, true), 2)).toBeNull();
  });
  it('what is owed, kept vows left out; no make-up fasts, no row for them', () => {
    const none = { owed: 0, left: 0, known: true };
    expect(openDebts(debtsOf(DEBTS, { owed: 6, left: 4, known: true })).map((d) => d.id)).toEqual([
      'qada',
      'vow-v1',
      'vow-v2',
      'kaffarah',
    ]);
    expect(debtsOf(DEBTS, { owed: 6, left: 4, known: true })[0]).toMatchObject({
      done: 2,
      target: 6,
      unknown: false,
    });
    expect(debtsOf(DEBTS, none).map((d) => d.id)).not.toContain('qada');
    expect(debtsOf(undefined, none)).toEqual([]);
  });
  it('the history wins over the recent logs, and unsent taps over both', () => {
    const op = { id: 'x', kind: 'clear' as const, body: { date: '2026-12-13' } };
    const m = logsByDate(
      [log('2026-12-14'), log('2026-12-13')],
      [log('2026-12-14', { status: 'broken' })],
      [op],
      TUESDAY
    );
    expect(m['2026-12-14']?.status).toBe('broken');
    expect(m['2026-12-13']).toBeUndefined();
  });
  it('reads the owed count strictly', () => {
    expect(['0', ' 7 ', '১০', '10000'].map(parseOwed)).toEqual([0, 7, 10, 10_000]);
    expect(['', '-1', '1.5', 'x', '10001'].map(parseOwed)).toEqual([null, null, null, null, null]);
  });
});

describe.each(['en', 'bn'] as const)('every state has its words (%s)', (lang) => {
  const KEY =
    /\b(fasting|fastingRules|excusedCard|home|common|salatTracker|settings|ramadan)\.[a-zA-Z_]/;
  it.each([
    ['ordinary', TUESDAY],
    ['Friday', FRIDAY],
    ['Arafah', '2026-05-26'],
    ['the 30th or Eid', '2027-03-09'],
    ['maybe Eid', '2027-03-10'],
    ['Eid', '2026-05-27'],
    ['Tashrīq', '2026-05-28'],
    ['Ramadan', '2027-02-20'],
    ['before Ramadan', '2027-01-19'],
  ])('%s', async (_name, day) => {
    setLang(lang);
    server.summary = DEBTS;
    at(day);
    await open();
    const all = JSON.stringify(screen.toJSON());
    expect(all).not.toMatch(KEY);
    expect(all).not.toMatch(/undefined|NaN|\{\{|—/);
  });
});
