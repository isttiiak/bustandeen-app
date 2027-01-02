import { loadZoneLookup, calcPrayerTimesForDay, formatTime } from '@bustandeen/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { applyServerProfile } from '@/features/auth/profile';
import { FastingHomeCard } from '@/features/fasting/components/FastingHomeCard';
import { resetDrawnFastForTests } from '@/features/fasting/drawnFast';
import { useTodayFast } from '@/features/fasting/hooks/useTodayFast';
import { fastProgress, ramadanDaysLeft } from '@/features/fasting/logic/homeCard';
import { isFastingDay } from '@/features/fasting/logic/quick';
import { bumpPrayerSettings } from '@/features/prayer-times/settingsStore';
import { HOME_SECTIONS, isOnHome, setOnHome } from '@/features/home/sections';
import { resetFastingWritesForTests } from '@/features/fasting/store';
import type { FastingLog } from '@/features/fasting/types';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { appOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';
import { Text } from '@/ui/Text';
import { ToastProvider } from '@/ui/Overlays';

// P7-08: Home's fasting card on real reads and writes, against a small stand-in for the fasting routes. Umm al-Qura
// dates: 2026-12-20 is a Sunday, 2026-12-21 is 12 Rajab, 2027-05-14 is 8 Dhul Ḥijjah.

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

let server: {
  logs: Map<string, FastingLog>;
  qadaOwed: number;
  cycle: unknown;
  down: boolean;
  /** Reads that never answer. */
  hang: boolean;
  sent: { method: string; path: string; body: Record<string, unknown> }[];
};
const fastLog = (date: string, over: Partial<FastingLog> = {}): FastingLog => ({
  date,
  category: 'voluntary',
  voluntaryKind: 'mon_thu',
  status: 'intended',
  ...over,
});

async function respond(
  path: string,
  opts: { method?: string; body?: Record<string, unknown>; query?: Record<string, string> } = {}
) {
  if (server.down) throw new ApiError({ kind: 'network' });
  const method = opts.method ?? 'GET';
  const body = opts.body ?? {};
  if (method !== 'GET') {
    server.sent.push({ method, path, body });
    if (method === 'PUT') server.logs.set(body.date as string, body as never);
    else server.logs.delete(path.split('date=')[1] ?? '');
    return { ok: true };
  }
  if (server.hang) return new Promise(() => undefined);
  if (path === '/fasting') return { log: server.logs.get(opts.query?.date ?? '') ?? null };
  if (path === '/fasting/summary')
    return {
      profile: { qadaOwed: server.qadaOwed, kaffarah: { active: false, targetDays: 60 }, vows: [] },
      qadaCompleted: 1,
      kaffarah: { completed: 0, currentRun: 0, runStale: false },
      stats: { thisMonth: 3 },
      recentLogs: [],
    };
  if (path === '/cycle/summary') return server.cycle;
  if (path === '/user/prefs') return { ok: true, prefs: {} };
  return {};
}

/** What Home does with it: the hook once, for the hero's line and the card. */
function Host() {
  const now = new Date();
  const fast = useTodayFast(now);
  return (
    <>
      {fast.fasting ? <Text testID="hero-line">line</Text> : null}
      <FastingHomeCard now={now} fast={fast} />
    </>
  );
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
async function open() {
  await render(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>
        <Host />
      </ToastProvider>
    </QueryClientProvider>
  );
  await settle();
}
function forget() {
  queryClient().clear();
  resetFastingWritesForTests();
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
const text = (id: string) => {
  const flat = (n: unknown): string =>
    typeof n === 'string'
      ? n
      : Array.isArray(n)
        ? n.map(flat).join('')
        : flat((n as { children?: unknown[] })?.children ?? '');
  return flat(screen.getByTestId(id).children.map((c) => (typeof c === 'string' ? c : c.children)));
};
/** What a screen reader says for it. */
const said = (id: string) => String(screen.getByTestId(id).props.accessibilityLabel);
const MONDAY = '2026-12-21';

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
  server = { logs: new Map(), qadaOwed: 0, cycle: {}, down: false, hang: false, sent: [] };
  mockRunner = null;
  mockPush.mockClear();
  resetDrawnFastForTests();
  api.request.mockReset();
  api.request.mockImplementation(respond);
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
  at(MONDAY);
});
afterEach(forget);

describe('a fasting day (the hero line)', () => {
  it('is an intended or kept fast, or a Ramadan day; never a broken one or her days', () => {
    expect(isFastingDay(undefined, 'normal', false)).toBe(false);
    expect(isFastingDay({ status: 'intended' }, 'normal', false)).toBe(true);
    expect(isFastingDay({ status: 'completed' }, 'normal', false)).toBe(true);
    expect(isFastingDay({ status: 'broken' }, 'normal', false)).toBe(false);
    expect(isFastingDay(undefined, 'ramadan', false)).toBe(true);
    expect(isFastingDay({ status: 'broken' }, 'ramadan', false)).toBe(false);
    expect(isFastingDay({ status: 'intended' }, 'ramadan', true)).toBe(false);
  });
  it('is never a ḥarām day, even with a fast logged before the moon was announced', () => {
    expect(isFastingDay({ status: 'intended' }, 'haram', false)).toBe(false);
  });
  it('before dawn it is the fast of the coming day', async () => {
    server.logs.set('2026-12-22', fastLog('2026-12-22'));
    at('2026-12-22', 3);
    await open();
    expect(has('hero-line')).toBe(true);
  });
});

describe('the end of Ramadan, before the moon is announced', () => {
  const rec = (hijriMonth: number, startDate: string) => ({
    country: 'BD',
    hijriYear: 1448,
    hijriMonth,
    startDate,
  });
  const records = (...r: object[]) => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify(r));
  };
  it('the possible 30th says both, with the times under "if", and never "fasting is ḥarām"', async () => {
    records(rec(9, '2027-02-09'));
    at('2027-03-10');
    await open();
    expect(text('home-fasting-open-day')).toMatch(/30th fast or Eid.*If Ramadan has 30 days: /);
    expect(text('home-ramadan')).toBe('Possible day 30');
    for (const id of ['home-fasting-haram', 'home-fasting-yes', 'hero-line'])
      expect(has(id)).toBe(false);
    // Thursday 11 March may be Eid, so it is not offered, nor Friday, whose caution says to join it with Thursday.
    expect(said('home-next-fast')).toMatch(/^Next sunnah fast: Saturday/);
    expect(text('home-fasting')).not.toMatch(/Thu/);
  });
  it('the day after offers no fast either', async () => {
    records(rec(9, '2027-02-09'));
    server.logs.set('2027-03-11', fastLog('2027-03-11'));
    at('2027-03-11');
    await open();
    expect(text('home-fasting-open-day')).toMatch(/may be Eid al-Fiṭr/);
    for (const id of ['home-fasting-yes', 'home-open-ramadan', 'hero-line'])
      expect(has(id)).toBe(false);
  });
  it("an own adjustment never brings a suggestion on the country's Eid", async () => {
    prefStore.setString(PREF_KEYS.hijriOffset, '1');
    prefStore.setString(PREF_KEYS.hijriManual, '1');
    at('2027-03-10');
    for (const all of [[rec(9, '2027-02-09')], [rec(9, '2027-02-09'), rec(10, '2027-03-11')]]) {
      records(...all);
      await open();
      expect(has('home-fasting-yes')).toBe(true);
      expect(said('home-next-fast')).toMatch(/^Next sunnah fast: Saturday/);
      await kill();
    }
  });
  it('a white day after Tashrīq is still named: its own virtue needs no day joined to it', async () => {
    // 21 May 2027 is Friday, 14 Dhul Ḥijjah; 20 May is the last day of Tashrīq.
    records(rec(12, '2027-05-08'));
    at('2027-05-20');
    await open();
    expect(said('home-next-fast')).toMatch(/^Next sunnah fast: Friday/);
  });
  it('once announced: Eid as before, or a Ramadan day', async () => {
    records(rec(9, '2027-02-09'), rec(10, '2027-03-10'));
    at('2027-03-10');
    await open();
    expect(has('home-fasting-haram')).toBe(true);
    expect(has('home-fasting-open-day')).toBe(false);
    await kill();
    records(rec(9, '2027-02-09'), rec(10, '2027-03-11'));
    await open();
    expect(has('hero-line')).toBe(true);
    expect(has('home-fasting-open-day')).toBe(false);
  });
});

describe('Fasting today?', () => {
  it('yes logs an intention of the suggested kind, a second tap clears it', async () => {
    await open();
    expect(has('hero-line')).toBe(false);
    await press('home-fasting-yes');
    expect(has('hero-line')).toBe(true);
    await sync();
    expect(server.sent[0]).toMatchObject({
      method: 'PUT',
      path: '/fasting/log',
      body: {
        date: MONDAY,
        category: 'voluntary',
        voluntaryKind: 'mon_thu',
        status: 'intended',
      },
    });
    await press('home-fasting-yes');
    await sync();
    expect(server.logs.size).toBe(0);
    expect(has('hero-line')).toBe(false);
  });
  it('broke sets it broken and keeps its kind, then a tap clears it', async () => {
    server.logs.set(MONDAY, fastLog(MONDAY, { category: 'qada', voluntaryKind: undefined }));
    await open();
    await press('home-fasting-broke');
    await sync();
    expect(server.logs.get(MONDAY)).toMatchObject({ category: 'qada', status: 'broken' });
    expect(screen.getByText('Broken')).toBeTruthy();
    expect(has('hero-line')).toBe(false);
    await press('home-fasting-yes');
    await sync();
    expect(server.logs.size).toBe(0);
  });
  it('a disliked day goes to the Fasting page, where the note is, and logs nothing (D40)', async () => {
    at('2026-12-18'); // a lone Friday
    await open();
    await press('home-fasting-yes');
    expect(mockPush).toHaveBeenCalledWith('/fasting');
    expect(server.sent).toEqual([]);
  });
  it('waits for the day to be read, so a tap cannot overwrite a fast already logged', async () => {
    server.hang = true;
    await open();
    await press('home-fasting-yes');
    expect(has('hero-line')).toBe(false);
  });
  it('offline it survives an app kill and is sent once', async () => {
    server.down = true;
    await open();
    await press('home-fasting-yes');
    await kill();
    await open();
    expect(has('hero-line')).toBe(true);
    await kill();
    server.down = false;
    at(MONDAY, 15); // what waited may be tried again
    await open();
    await sync();
    await sync();
    expect(server.sent.map((s) => s.method)).toEqual(['PUT']);
  });
  it('a guest is told what an account keeps, and nothing is read or sent', async () => {
    Object.assign(mockAuth, { status: 'guest', user: null });
    setCacheOwner(null);
    await open();
    await press('home-fasting-yes');
    expect(api.request).not.toHaveBeenCalled();
    expect(has('hero-line')).toBe(false);
  });
});

describe('the kind of day', () => {
  it('an announced Eid: the ḥarām line and no button', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'SA');
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ country: 'SA', hijriYear: 1448, hijriMonth: 10, startDate: '2027-03-09' }])
    );
    at('2027-03-09');
    await open();
    expect(has('home-fasting-haram')).toBe(true);
    expect(has('home-fasting-yes')).toBe(false);
  });
  it('Ramadan: opens the Ramadan page, and the pill names the day', async () => {
    at('2027-02-20');
    await open();
    expect(has('home-fasting-yes')).toBe(false);
    expect(text('home-ramadan')).toBe('Day 13');
    expect(said('home-ramadan')).toBe('Ramadan · Day 13');
    expect(has('hero-line')).toBe(true);
    await press('home-open-ramadan');
    await press('home-ramadan');
    expect(mockPush.mock.calls).toEqual([['/ramadan'], ['/ramadan']]);
  });
  it('Ramadan is named from 30 days before it, not earlier (owner, D62)', async () => {
    at('2027-01-09');
    await open();
    expect(text('home-ramadan')).toBe('Ramadan in 30d');
    await kill();
    for (const day of ['2027-01-08', MONDAY]) {
      at(day);
      await open();
      expect(has('home-ramadan')).toBe(false);
      await kill();
    }
  });
  it('her days: excused, and nothing else', async () => {
    applyServerProfile('u1', { gender: 'female' } as never);
    server.cycle = {
      active: { startDate: '2026-12-19' },
      logs: [{ startDate: '2026-12-19' }],
      partialDays: [],
    };
    await open();
    for (const id of [
      'home-fasting-yes',
      'home-ramadan',
      'home-next-fast',
      'hero-line',
      'home-fasting-month',
      'home-fasting-times',
      'home-fasting-left',
    ])
      expect(has(id)).toBe(false);
  });
});

describe('discreet mode (a shared phone)', () => {
  const hers = () => {
    applyServerProfile('u1', { gender: 'female' } as never);
    server.cycle = { active: { startDate: '2026-12-19' }, logs: [{ startDate: '2026-12-19' }] };
  };
  const prefs = (answer: () => unknown) =>
    api.request.mockImplementation(async (path: string, opts) =>
      path === '/user/prefs' ? answer() : respond(path, opts)
    );
  it.each([
    ['on', () => ({ prefs: { bustandeen_discreet_mode: { v: '1', t: 1 } } })],
    [
      'not readable',
      () => {
        throw new ApiError({ kind: 'network' });
      },
    ],
  ])('%s: the card says nothing of her days', async (_name, answer) => {
    hers();
    prefs(answer);
    await open();
    expect(screen.queryByText(/excused/i)).toBeNull();
    expect(has('home-fasting-month')).toBe(true);
    expect(has('home-next-fast')).toBe(true);
    // The question and its button too: a missing one would be a hint. A tap only draws the card as on any other day.
    await press('home-fasting-yes');
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByTestId('home-fasting-yes')).toBeSelected();
    await sync();
    expect(server.sent).toEqual([]);
  });
  const discreet = () => prefs(() => ({ prefs: { bustandeen_discreet_mode: { v: '1', t: 1 } } }));
  /** What is on the screen after Yes, by the parts of the card and the line above it. */
  const parts = () =>
    ['hero-line', 'home-fasting-left', 'home-fasting-broke', 'home-fasting-times'].map(has);
  it('after Yes her day looks as any other, and nothing is saved, queued or sent (G9)', async () => {
    await open();
    await press('home-fasting-yes');
    const ordinary = parts();
    const words = text('home-fasting-left');
    await kill();
    server.logs.clear();
    server.sent = [];
    hers();
    discreet();
    await open();
    expect(parts()).not.toEqual(ordinary);
    await press('home-fasting-yes');
    expect(parts()).toEqual(ordinary);
    expect(text('home-fasting-left')).toBe(words);
    expect(screen.queryByText('Will sync')).toBeNull();
    await press('home-fasting-broke');
    expect(screen.getByTestId('home-fasting-yes')).not.toBeSelected();
    await press('home-fasting-yes');
    await press('home-fasting-yes');
    expect(screen.getByTestId('home-fasting-yes')).toBeSelected();
    expect((await appOutbox()).unsent('u1', 'fasting')).toBe(0);
    await sync();
    expect(server.sent).toEqual([]);
  });
  it('what was drawn is gone once the app was closed, and never counts on another day', async () => {
    hers();
    discreet();
    await open();
    await press('home-fasting-yes');
    await kill();
    resetDrawnFastForTests();
    await open();
    expect(screen.getByTestId('home-fasting-yes')).not.toBeSelected();
    await press('home-fasting-yes');
    await screen.unmount();
    at('2026-12-22');
    await open();
    expect(screen.getByTestId('home-fasting-yes')).not.toBeSelected();
  });
  it('a drawn fast is not shown once discreet mode is off', async () => {
    hers();
    discreet();
    await open();
    await press('home-fasting-yes');
    await kill();
    prefs(() => ({ prefs: { bustandeen_discreet_mode: { v: '0', t: 1 } } }));
    await open();
    expect(screen.getByText(/excused/i)).toBeTruthy();
    expect(has('home-fasting-left')).toBe(false);
  });
  it.each([
    ['on', '1', true],
    ['off', '0', false],
  ])('%s: a day of Ramadan, the plain iftar line (without it a hint)', async (_name, v, shown) => {
    at('2027-02-20', 13);
    applyServerProfile('u1', { gender: 'female' } as never);
    server.cycle = { active: { startDate: '2027-02-18' }, logs: [{ startDate: '2027-02-18' }] };
    prefs(() => ({ prefs: { bustandeen_discreet_mode: { v, t: 1 } } }));
    await open();
    expect(has('hero-line')).toBe(shown);
    // The card too is the one everyone sees that day, or the difference would be a hint.
    for (const id of ['home-open-ramadan', 'home-fasting-left', 'home-ramadan-fasted'])
      expect(has(id)).toBe(shown);
  });
  it.each([
    ['on', '1', false],
    ['off', '0', true],
  ])('%s: the number of fasts to make up', async (_name, v, shown) => {
    // 19 January 2027, within the 30 days of the make-up notice, and no period going on.
    at('2027-01-19');
    applyServerProfile('u1', { gender: 'female' } as never);
    server.cycle = { active: null, logs: [] };
    server.qadaOwed = 4;
    prefs(() => ({ prefs: { bustandeen_discreet_mode: { v, t: 1 } } }));
    await open();
    expect(has('home-fasting-month')).toBe(true);
    expect(has('home-fasting-qada')).toBe(shown);
    expect(has('qada-notice')).toBe(shown);
  });
  it('off: it says she is excused', async () => {
    hers();
    prefs(() => ({ prefs: { bustandeen_discreet_mode: { v: '0', t: 1 } } }));
    await open();
    expect(screen.getByText(/excused/i)).toBeTruthy();
  });
});

describe('a fast changed offline', () => {
  it('says it will sync', async () => {
    await open();
    server.down = true;
    await press('home-fasting-yes');
    expect(screen.getByText('Will sync')).toBeTruthy();
  });
});

describe('the fasting card on Home', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getString: (k: string) => m.get(k),
      setString: (k: string, v: string) => void m.set(k, v),
      remove: (k: string) => void m.delete(k),
    } as PrefStore;
  };
  it('today and the verse only once switched on; a fasting switch of an older version changes nothing', () => {
    const store = memory();
    store.setString(PREF_KEYS.appHome, '{"fasting":false}');
    expect(isOnHome('today', store)).toBe(false);
    expect(isOnHome('verse', store)).toBe(false);
    setOnHome('verse', true, store);
    expect(isOnHome('verse', store)).toBe(true);
    expect(isOnHome('today', store)).toBe(false);
    expect(HOME_SECTIONS).not.toContain('fasting');
  });
  it("the website's own choice for its Home, or a broken value, does not count", () => {
    const store = memory();
    store.setString(PREF_KEYS.homeSectionsOff, '["today"]');
    setOnHome('today', true, store);
    expect(isOnHome('today', store)).toBe(true);
    store.setString(PREF_KEYS.appHome, 'not json');
    expect(isOnHome('today', store)).toBe(false);
  });
});

describe('the day of a fast (D62)', () => {
  const times = { sehri: dhaka(MONDAY, 5, 16), maghrib: dhaka(MONDAY, 17, 24) };
  it('counts to the end of suhoor, then to iftar, then no more; never 0 before the time', () => {
    expect(fastProgress(dhaka(MONDAY, 4, 16), times)).toEqual({
      next: 'suhoor',
      hours: 0,
      minutes: 59,
      at: 0,
    });
    expect(fastProgress(times.sehri, times)).toMatchObject({
      next: 'iftar',
      hours: 12,
      minutes: 7,
      at: 0,
    });
    expect(fastProgress(dhaka(MONDAY, 14), times)).toMatchObject({ hours: 3, minutes: 23 });
    const last = new Date(+times.maghrib - 1000);
    expect(fastProgress(last, times)).toMatchObject({ hours: 0, minutes: 1 });
    expect(fastProgress(times.maghrib, times)).toBeNull();
  });
  it('the days left are two numbers while the length is open', () => {
    expect(ramadanDaysLeft(12, 30, false)).toEqual([18, 18]);
    expect(ramadanDaysLeft(12, 29, false)).toEqual([17, 17]);
    expect(ramadanDaysLeft(12, 30, true)).toEqual([17, 18]);
    expect(ramadanDaysLeft(29, 30, true)).toEqual([0, 1]);
  });
  it('asks until a fast is marked, then counts to iftar with its kind', async () => {
    await open();
    expect(has('home-fasting-left')).toBe(false);
    expect(text('home-fasting-change')).toMatch(/^Fasting today\?Monday/);
    await press('home-fasting-yes');
    expect(said('home-fasting-left')).toMatch(/^\d+ h \d+ m until iftar$/);
    expect(text('home-fasting-left')).toMatch(/until iftar · Monday/);
    expect(has('home-fasting-change')).toBe(false);
    await press('home-fasting-broke');
    expect(has('home-fasting-left')).toBe(false);
  });
  it('in Ramadan: the countdown, and the month as on the Ramadan page', async () => {
    at('2027-02-20');
    for (const day of ['2027-02-18', '2027-02-19'])
      server.logs.set(
        day,
        fastLog(day, { category: 'ramadan', voluntaryKind: undefined, status: 'completed' })
      );
    // A fast of another kind on a Ramadan date is not one of them.
    server.logs.set('2027-02-17', fastLog('2027-02-17', { status: 'completed' }));
    api.request.mockImplementation(async (path: string, opts) => {
      if (path === '/fasting/history') return { logs: [...server.logs.values()] };
      if (path.startsWith('/fasting/tarawih')) return { nights: ['2027-02-18', '2026-02-20'] };
      return respond(path, opts);
    });
    await open();
    expect(said('home-fasting-left')).toMatch(/until iftar$/);
    expect(text('home-ramadan-fasted')).toBe('2Fasted');
    expect(text('home-ramadan-tarawih')).toBe('1Tarawih');
    expect(has('home-fasting-qada')).toBe(false);
    await press('home-fasting-open');
    expect(mockPush).toHaveBeenCalledWith('/ramadan');
  });
  it("in Ramadan after Maghrib: the next fast's times, never those of Eid", async () => {
    const said = (day: string, eve: string) => {
      const { sehri, maghrib } = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, day);
      return `${eve}Suhoor ends${formatTime(sehri)}Iftar (Maghrib)${formatTime(maghrib)}`;
    };
    at('2027-02-20', 13);
    await open();
    expect(text('home-fasting-times')).toBe(said('2027-02-20', ''));
    await kill();
    at('2027-02-20', 21);
    await open();
    expect(text('home-fasting-times')).toBe(said('2027-02-21', 'Tomorrow'));
    await kill();
    // The month is announced from 9 February: 9 March is its 29th day, and a 30th is only possible.
    const month = (hijriMonth: number, startDate: string) => ({
      country: 'BD',
      hijriYear: 1448,
      hijriMonth,
      startDate,
    });
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([month(9, '2027-02-09')]));
    at('2027-03-09', 21);
    await open();
    expect(text('home-fasting-times')).toBe(
      said('2027-03-10', 'Tomorrow · If Ramadan has 30 days')
    );
    await kill();
    // Eid announced for tomorrow: no suhoor for it.
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([month(9, '2027-02-09'), month(10, '2027-03-10')])
    );
    await open();
    expect(text('home-fasting-times')).toBe(said('2027-03-09', ''));
  });
  it('without a place there is no countdown and no times, and the question stays', async () => {
    clearPlace();
    await open();
    await press('home-fasting-yes');
    for (const id of ['home-fasting-left', 'home-fasting-times']) expect(has(id)).toBe(false);
    expect(has('home-fasting-change')).toBe(true);
  });
  it('fasts to make up are not shown as 0 before they are read', async () => {
    server.hang = true;
    await open();
    expect(text('home-fasting-qada')).toMatch(/^-/);
    expect(text('home-fasting-month')).toMatch(/^-/);
  });
});

describe('the next sunnah fast, with its own times', () => {
  it.each([
    ['2026-12-20', /^Next sunnah fast: Monday · /],
    ['2026-12-21', /^Next sunnah fast: Tuesday, .*B/],
  ])('from %s', async (day, words) => {
    at(day);
    await open();
    expect(said('home-next-fast')).toMatch(words);
    expect(said('home-next-fast')).toMatch(/\d\d?:\d\d AM.*\d\d?:\d\d PM$/);
  });
  it('no lone Friday beside a Saturday that may be Eid: its note would say to join them', async () => {
    at('2027-05-13');
    await open();
    expect(said('home-next-fast')).not.toMatch(/Friday|Saturday/);
    expect(has('home-friday-note')).toBe(false);
  });
  it('Arafah only once Dhul Ḥijjah is known: it may be Eid where the month began a day early', async () => {
    at('2027-05-14');
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    await open();
    expect(said('home-next-fast')).not.toMatch(/Saturday|Araf/);
    await kill();
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ country: 'GB', hijriYear: 1448, hijriMonth: 12, startDate: '2027-05-07' }])
    );
    await open();
    expect(said('home-next-fast')).toMatch(/^Next sunnah fast: Saturday, .*Araf/);
    prefStore.remove(PREF_KEYS.moonSighting);
    prefStore.remove(PREF_KEYS.hijriCountry);
  });
  // 2027-05-07 is a Friday and 1 Dhul Ḥijjah; 2027-05-14 is a Friday before ʿArafah.
  it('a Friday that would be fasted alone comes with the note', async () => {
    at('2027-05-06');
    await open();
    expect(said('home-next-fast')).toMatch(/^Next sunnah fast: Friday/);
    expect(text('home-friday-note')).toMatch(/^Do not fast Friday by itself/);
    await press('home-fasting-yes'); // Thursday fasted too: joined
    expect(has('home-friday-note')).toBe(false);
  });
  it('no note for a Friday with its own virtue, nor for another day', async () => {
    at('2027-06-17'); // Friday the 18th is a white day
    await open();
    expect(said('home-next-fast')).toMatch(/^Next sunnah fast: Friday/);
    expect(has('home-friday-note')).toBe(false);
    await kill();
    at('2026-12-20');
    await open();
    expect(has('home-friday-note')).toBe(false);
  });
  it('follows a change of the prayer time settings while Home is open', async () => {
    await open();
    const before = said('home-next-fast');
    await act(async () => {
      prefStore.setString('bustandeen_calc_method', 'MuslimWorldLeague');
      bumpPrayerSettings();
    });
    await settle();
    expect(said('home-next-fast')).not.toBe(before);
    prefStore.remove('bustandeen_calc_method');
  });
  it('without a place it gives no times', async () => {
    clearPlace();
    await open();
    expect(said('home-next-fast')).not.toMatch(/\d:\d\d/);
  });
});

describe('the make-up notice', () => {
  it('shows in the last 30 days before Ramadan when fasts are owed, and opens Fasting', async () => {
    server.qadaOwed = 4;
    at('2027-01-19');
    await open();
    await press('qada-notice');
    expect(mockPush).toHaveBeenCalledWith('/fasting');
  });
  it.each([
    ['2027-01-08', 4], // 31 days before
    ['2027-01-19', 1], // all made up
    ['2027-02-20', 4], // Ramadan has begun
  ])('not on %s with %i owed', async (day, owed) => {
    server.qadaOwed = owed;
    at(day);
    await open();
    expect(has('qada-notice')).toBe(false);
  });
  it('counts her days of last Ramadan, and waits until they are read', async () => {
    applyServerProfile('u1', { gender: 'female' } as never);
    // Ramadan 1449 begins on 28 January 2028.
    at('2028-01-10');
    server.cycle = {
      active: null,
      logs: [],
      fastEpisodes: [{ from: '2027-02-15', to: '2027-02-21' }],
    };
    await open();
    expect(text('qada-notice')).toMatch(/\b7\b/);
    await kill();
    server.qadaOwed = 4;
    api.request.mockImplementation(async (path: string, opts) => {
      if (path === '/cycle/summary') throw new ApiError({ kind: 'network' });
      return respond(path, opts);
    });
    await open();
    expect(has('qada-notice')).toBe(false);
  });
  it.each(['en', 'bn'] as const)('has every word (%s)', async (lang) => {
    setLang(lang);
    server.qadaOwed = 4;
    at('2027-01-19');
    await open();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
      /undefined|\{\{|"(home|ramadan|fasting\w*)\.\w+/
    );
  });
});
