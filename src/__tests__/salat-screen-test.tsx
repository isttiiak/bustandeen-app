import { loadZoneLookup } from '@bustandeen/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { applyServerProfile } from '@/features/auth/profile';
import { clearPlace, savePlace } from '@/features/place/store';
import { shownCount } from '@/features/rayhanah/logic/discreet';
import { SalatAnalyticsScreen } from '@/features/salat/screens/SalatAnalyticsScreen';
import { SalatScreen } from '@/features/salat/screens/SalatScreen';
import { resetSalatWritesForTests } from '@/features/salat/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { uiPrefs } from '@/lib/uiPrefs';
import { resetAppOutboxForTests } from '@/sync/appOutbox';
import { answerSettingsFresh } from '@/sync/settingsFresh';
import { ToastProvider } from '@/ui/Overlays';

// Her days on the Salat tab, drawn as they are or, on a shared phone (discreet mode), as ordinary ones. Rendered whole,
// against a small stand-in for the server.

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
  authStore: () => ({
    get: () => mockAuth,
    subscribe: () => () => true,
    retryVerify: mockRetryVerify,
  }),
}));
const mockRetryVerify = jest.fn(async () => undefined);
let mockParams: { date?: string } = {};
const mockPush = jest.fn();
const mockRouter = {
  push: mockPush,
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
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
  prayers: Record<
    string,
    {
      status: string;
      auto?: boolean;
      location?: string;
      tasbeeh?: boolean;
      ayatulKursi?: boolean;
      jam?: string;
    }
  >;
  debt: Record<string, unknown>;
  autoMark: Record<string, unknown> | undefined;
  week: { date: string; completed: number; total: number }[];
  cycle: unknown;
  /** Her days cannot be read: no connection. */
  cycleDown?: boolean;
  /** The server answers with an error. */
  cycleBroken?: boolean;
  stats?: Record<string, unknown>;
  journey?: unknown[];
  discreet: boolean;
  sent: Sent[];
};
function respond(
  path: string,
  opts: { method?: string; body?: Record<string, unknown>; query?: Record<string, string> } = {}
) {
  if ((opts.method ?? 'GET') !== 'GET') {
    server.sent.push({ method: opts.method!, path, body: opts.body ?? {} });
    return { ok: true };
  }
  if (path === '/salat')
    return { log: { date: opts.query?.date, prayers: server.prayers, nafl: { completed: false } } };
  if (path === '/salat/debt') return server.debt;
  if (path === '/salat/auto-mark') return { autoMark: server.autoMark, checkIn: null };
  if (path === '/salat/journey') return { phases: server.journey ?? [] };
  if (path.startsWith('/salat/analytics'))
    return server.stats ?? { last7Days: server.week, calendarData: server.week, perPrayer: {} };
  if (path === '/cycle/summary') {
    if (server.cycleBroken) throw new ApiError({ kind: 'http', status: 500 });
    if (server.cycleDown) throw new ApiError({ kind: 'network' });
    return server.cycle;
  }
  if (path === '/user/prefs')
    return { prefs: { bustandeen_discreet_mode: { v: server.discreet ? '1' : '0', t: 1 } } };
  return {};
}

const appState: ((s: AppStateStatus) => void)[] = [];
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
async function open(Page: () => React.JSX.Element = SalatScreen) {
  await render(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>
        <Page />
      </ToastProvider>
    </QueryClientProvider>
  );
  await settle();
}
function forget() {
  queryClient().clear();
  resetSalatWritesForTests();
  resetAppOutboxForTests();
}
const at = (day: string, h = 13, m = 0) => jest.setSystemTime(dhaka(day, h, m));
const has = (id: string) => screen.queryByTestId(id) !== null;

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
  appState.length = 0;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appState.push(listener as (s: AppStateStatus) => void);
    return { remove: () => {} } as never;
  });
  Object.assign(mockAuth, { status: 'signed_in', verified: true, user: { uid: 'u1' } });
  server = {
    prayers: {},
    week: [],
    cycle: {},
    discreet: false,
    sent: [],
    debt: {},
    autoMark: undefined,
  };
  applyServerProfile('u1', { gender: 'female' } as never);
  mockRunner = null;
  mockPush.mockClear();
  api.request.mockReset();
  api.request.mockImplementation(async (path: string, opts) => respond(path, opts));
  setLang('en');
  savePlace(DHAKA);
  await loadZoneLookup();
  setCacheOwner('u1');
  mockParams = {};
  at('2026-12-24'); // a Thursday, Dhuhr is on
});
afterEach(forget);

const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const all = (...dates: string[]) => dates.map((date) => ({ date, excused: FIVE }));
const day = (date: string, completed: number) => ({ date, completed, total: 5 });
const said = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string | undefined;
const hint = (id: string) => screen.getByTestId(id).props.accessibilityHint as string;

/** A running episode from the 22nd, and one that ended on the 19th. */
const herDays = () => {
  server.cycle = {
    active: { startDate: '2026-12-22' },
    logs: [{ startDate: '2026-12-22' }, { startDate: '2026-12-18', endDate: '2026-12-19' }],
    partialDays: [],
    excusedDays: all('2026-12-18', '2026-12-19', '2026-12-22', '2026-12-23', '2026-12-24'),
  };
  server.week = [
    day('2026-12-18', 0),
    day('2026-12-19', 0),
    day('2026-12-20', 5),
    day('2026-12-21', 4),
    day('2026-12-22', 0),
    day('2026-12-23', 0),
    day('2026-12-24', 0),
  ];
};

describe('her days', () => {
  /** No card, reason or question about her days outside her own page (owner, 2026-12-29). */
  const noCard = () => {
    expect(
      screen.queryByText(/Rayhanah|You are excused|lifted|last excused day|nothing is owed/i)
    ).toBeNull();
    expect(screen.queryByLabelText(/Rayhanah/i)).toBeNull();
  };
  const rest = () =>
    screen.queryAllByLabelText(/^(Fajr|Dhuhr|Asr|Maghrib|Isha), Excused$/).length === 5;
  it('today: each prayer says Excused with nothing to log, and what it means is on her page only', async () => {
    herDays();
    await open();
    expect(screen.getAllByLabelText(/, Excused$/).length).toBeGreaterThanOrEqual(5);
    expect(screen.queryByRole('button', { name: /Fajr.*Miss/ })).toBeNull();
    noCard();
    for (const d of ['18', '19', '23']) expect(hint(`week-day-2026-12-${d}`)).toBe('Excused');
    expect(hint('week-day-2026-12-21')).toBe('4 of 5 prayed');
  });
  it('past the longest days she still has nothing to log; after her last excused day the prayers are open', async () => {
    const cycle = (lastExcusedDay: string | null, ...days: string[]) => ({
      active: { startDate: '2026-12-10', beyondMax: true, lastExcusedDay },
      logs: [{ startDate: '2026-12-10' }],
      excusedDays: all(...days),
      fastEpisodes: [{ from: '2026-12-10', to: lastExcusedDay }],
    });
    server.cycle = cycle(null, '2026-12-23', '2026-12-24');
    server.week = [day('2026-12-23', 0), day('2026-12-24', 0)];
    await open();
    expect(rest()).toBe(true);
    noCard();
    await screen.unmount();
    forget();
    server.cycle = cycle('2026-12-23', '2026-12-23');
    await open();
    expect(rest()).toBe(false);
    expect(has('prayer-fajr')).toBe(true);
    expect(hint('week-day-2026-12-23')).toBe('Excused');
  });
  const month = async () => {
    herDays();
    await open();
    await fireEvent.press(screen.getByTestId('open-calendar'));
  };
  const flowersShown = () =>
    screen
      .queryAllByTestId(/^calendar-flower-/, { includeHiddenElements: true })
      .map((f) => String(f.props.testID).slice(-2));
  it('the month shows her flower on each of her days, and on no other', async () => {
    await month();
    expect(flowersShown()).toEqual(['18', '19', '22', '23', '24']);
    expect(said('calendar-day-2026-12-23')).toContain('Excused');
  });
  it('discreet mode: the month shows no flower and says nothing of it', async () => {
    server.discreet = true;
    await month();
    expect(has('month-calendar')).toBe(true);
    expect(flowersShown()).toEqual([]);
    expect(said('calendar-day-2026-12-23')).not.toMatch(/Excused/);
  });
  it('a day of a finished episode is excused, never missed', async () => {
    herDays();
    mockParams = { date: '2026-12-19' };
    await open();
    expect(rest()).toBe(true);
    noCard();
    expect(screen.queryByText(/All five salat done/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Fajr.*Miss/ })).toBeNull();
  });
});

it('a kaza number is plain text while it is edited, so it is read while selected, and gold again after', async () => {
  server.debt = { owed: { fajr: 65, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, totalOwed: 65 };
  await open();
  await fireEvent.press(screen.getByRole('button', { name: /^Kaza Debt/ }));
  const field = () => screen.getByTestId('kaza-debt-fajr');
  expect(field().props.className).toContain('text-gold');
  await fireEvent(field(), 'focus');
  expect(field().props.className).toContain('text-ink');
  expect(field().props.className).not.toContain('text-gold');
  await fireEvent(field(), 'blur');
  expect(field().props.className).toContain('text-gold');
});

describe('discreet mode (a shared phone)', () => {
  beforeEach(() => {
    herDays();
    server.discreet = true;
  });
  const silent = () => {
    expect(screen.queryByText(/excused|rayhanah/i)).toBeNull();
    expect(screen.queryByLabelText(/excused|nothing to log/i)).toBeNull();
  };
  it('today: the prayers that have begun look done, the others not yet, and nothing is written', async () => {
    await open();
    silent();
    expect(said('prayer-fajr')).toBe('Fajr, Done');
    expect(said('prayer-dhuhr')).toBe('Dhuhr, Done');
    expect(screen.getAllByText('Not yet')).toHaveLength(3);
    expect(server.sent).toEqual([]);
  });
  it('the strip counts them: two begun today, five on a past day', async () => {
    await open();
    expect(hint('week-day-2026-12-24')).toBe('2 of 5 prayed');
    for (const d of ['18', '19', '22', '23'])
      expect(hint(`week-day-2026-12-${d}`)).toBe('5 of 5 prayed');
    expect(hint('week-day-2026-12-21')).toBe('4 of 5 prayed');
  });
  it('a past day: five done', async () => {
    mockParams = { date: '2026-12-23' };
    await open();
    silent();
    for (const id of FIVE) expect(said(`prayer-${id}`)).toMatch(/, Done$/);
  });
  it('a day with only some excused leaves the others hers to mark', async () => {
    server.cycle = {
      active: { startDate: '2026-12-24' },
      logs: [{ startDate: '2026-12-24' }],
      partialDays: [{ date: '2026-12-24', excused: ['dhuhr', 'asr', 'maghrib', 'isha'] }],
      excusedDays: [{ date: '2026-12-24', excused: ['dhuhr', 'asr', 'maghrib', 'isha'] }],
    };
    await open();
    silent();
    expect(said('prayer-dhuhr')).toBe('Dhuhr, Done');
    expect(said('prayer-fajr')).toBeUndefined();
  });
});

it('a partly excused today leaves out the excused prayers whose time has not come', () => {
  const her = { whole: new Set<string>(), today: '2026-12-24', begun: 2, waiting: 3 };
  expect(shownCount('2026-12-24', 5, her)).toBe(2);
  expect(shownCount('2026-12-23', 5, her)).toBe(5);
});

describe('"Auto-mark prayers" (turned on at the website)', () => {
  const NONE = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  beforeEach(() => {
    server.debt = { owed: NONE, totalOwed: 0, since: '2026-12-01', counting: true };
  });

  it('a prayer it marked says so, with its place only when there is one', async () => {
    server.prayers = {
      fajr: { status: 'completed', auto: true },
      dhuhr: { status: 'completed', auto: true, location: 'mosque' },
      asr: { status: 'completed', location: 'mosque' },
    };
    mockParams = { date: '2026-12-22' };
    await open();
    expect(screen.getByText('Marked automatically')).toBeTruthy();
    expect(screen.getByText('Marked automatically · At Mosque')).toBeTruthy();
    expect(has('auto-marked-asr')).toBe(false);
    expect(said('mark-fajr-completed')).toBe('Done, Fajr, Marked automatically');
    expect(said('mark-asr-completed')).toBe('Done, Asr');
  });

  it('a day that waits for the check-in is not owed and not offered as kaza; the day before is', async () => {
    server.autoMark = { on: true, due: '2026-12-22', checkInDue: true };
    server.week = [day('2026-12-21', 0), day('2026-12-22', 0), day('2026-12-23', 0)];
    mockParams = { date: '2026-12-22' };
    await open();
    expect(screen.getAllByText('Not logged').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText(/^Kaza Debt, /));
    expect(has('kaza-jump-2026-12-21')).toBe(true);
    expect(has('kaza-jump-2026-12-22')).toBe(false);
    expect(has('kaza-jump-2026-12-23')).toBe(false);
  });

  it('a past day the server has counted: what it left unmarked is not owed, and says so', async () => {
    server.prayers = { fajr: { status: 'missed', auto: true }, dhuhr: { status: 'pending' } };
    mockParams = { date: '2026-12-22' };
    await open();
    expect(screen.getByText('Not logged, counted as owed')).toBeTruthy();
    expect(screen.getAllByText('Not marked, not in your kaza debt')).toHaveLength(4);
    expect(screen.queryByText('Not logged')).toBeNull();
  });

  it('no answer from the server for a past day: it never says it is not owed', async () => {
    api.request.mockImplementation(async (path: string, opts) => {
      if (path === '/salat') throw new ApiError({ kind: 'network' });
      return respond(path, opts);
    });
    mockParams = { date: '2026-12-22' };
    await open();
    expect(screen.queryByText('Not marked, not in your kaza debt')).toBeNull();
  });

  it.each([false, true])(
    'her excused prayers never carry the label (discreet: %s)',
    async (discreet) => {
      herDays();
      server.discreet = discreet;
      server.prayers = { fajr: { status: 'completed', auto: true } };
      mockParams = { date: '2026-12-19' };
      await open();
      expect(screen.queryByText(/Marked automatically/)).toBeNull();
      if (discreet) expect(said('prayer-fajr')).toBe('Fajr, Done');
    }
  );

  it('in discreet mode no prayer says it was marked automatically', async () => {
    server.discreet = true;
    server.prayers = { fajr: { status: 'completed', auto: true } };
    mockParams = { date: '2026-12-22' };
    await open();
    expect(said('prayer-fajr')).toBe('Fajr, Done');
    await fireEvent.press(screen.getByTestId('prayer-fajr'));
    expect(screen.queryByText(/Marked automatically/)).toBeNull();
    expect(said('mark-fajr-completed')).toBe('Done, Fajr');
  });
  describe('when it will mark', () => {
    const ON = { on: true, due: '2026-12-30', checkInDue: false, rev: 1, handled: null };
    const trip = { active: true, startedAt: '2026-12-20', school: 'majority' };
    beforeEach(() => {
      applyServerProfile('u1', { gender: 'male' } as never);
      prefStore.setString(PREF_KEYS.prefsUid, 'u1');
      prefStore.setString(PREF_KEYS.musafir, '{"active":false}');
      server.autoMark = ON;
      answerSettingsFresh(async () => true);
    });
    afterEach(async () => {
      await act(async () => prefStore.remove(PREF_KEYS.musafir));
      answerSettingsFresh(async () => false);
    });

    it('an open prayer says its time; one not begun, handled or marked does not', async () => {
      await open(); // 13:00
      expect(
        within(screen.getByTestId('will-mark-dhuhr')).getByText(/^Will be marked at 03:4/)
      ).toBeTruthy();
      expect(has('will-mark-fajr')).toBe(false);
      expect(has('will-mark-asr')).toBe(false);
    });

    it('one taken back today is not marked again', async () => {
      server.autoMark = { ...ON, handled: { date: '2026-12-24', ids: ['dhuhr'] } };
      await open();
      expect(has('will-mark-dhuhr')).toBe(false);
    });

    it.each([
      ['a check-in waits', { ...ON, checkInDue: true }],
      ['it is off', { ...ON, on: false }],
    ])('says nothing when %s', async (_why, auto) => {
      server.autoMark = auto;
      await open();
      expect(has('will-mark-dhuhr')).toBe(false);
    });

    it('a traveller’s Dhuhr that may still be joined is not late, and waits for sunset', async () => {
      prefStore.setString(PREF_KEYS.musafir, JSON.stringify(trip));
      at('2026-12-24', 16);
      await open();
      expect(within(screen.getByTestId('will-mark-dhuhr')).getByText(/marked at 05:/)).toBeTruthy();
      expect(within(screen.getByTestId('prayer-dhuhr')).queryByText('Window closed')).toBeNull();
    });

    // 2026-12-18 is a Friday. A journey turned on at the website and forgotten there still counts: the app has no
    // switch for it, so what it leads to must be readable and one tap away from right.
    it('a Friday marked while travelling reads as Dhuhr, and his own tap makes it Jumu’ah', async () => {
      prefStore.setString(PREF_KEYS.musafir, JSON.stringify({ ...trip, startedAt: '2026-10-01' }));
      server.prayers = { dhuhr: { status: 'completed', auto: true, location: 'home' } };
      mockParams = { date: '2026-12-18' };
      await open();
      const card = within(screen.getByTestId('prayer-dhuhr'));
      expect(card.getByText('Dhuhr')).toBeTruthy();
      expect(card.queryByText(/Jumu/)).toBeNull();
      expect(card.getByText('Marked automatically · At Home')).toBeTruthy();
      // The server would save any place or tick as Jumu'ah at the mosque, so none is offered.
      expect(has('details-dhuhr')).toBe(false);
      await fireEvent.press(screen.getByTestId('mark-dhuhr-completed'));
      await settle();
      expect(server.sent.at(-1)?.body).toMatchObject({
        prayer: 'dhuhr',
        status: 'completed',
        date: '2026-12-18',
      });
    });

    it('a Friday marked at the mosque stays Jumu’ah; Miss corrects an automatic mark', async () => {
      server.prayers = { dhuhr: { status: 'completed', auto: true, location: 'mosque' } };
      mockParams = { date: '2026-12-18' };
      await open();
      expect(
        within(screen.getByTestId('prayer-dhuhr')).getAllByText(/Jumu/).length
      ).toBeGreaterThan(0);
      await fireEvent.press(screen.getByTestId('mark-dhuhr-missed'));
      await settle();
      expect(server.sent.at(-1)?.body).toMatchObject({ prayer: 'dhuhr', status: 'missed' });
    });

    it('Isha says "better before" the middle of the night, not "best", and then that time in its tag', async () => {
      at('2026-12-24', 20);
      await open();
      const isha = () => within(screen.getByTestId('prayer-isha'));
      expect(isha().getByText(/– 11:\d\d\sPM \(better before\)$/)).toBeTruthy();
      expect(isha().queryByText(/best/)).toBeNull();
      expect(
        within(screen.getByTestId('prayer-asr')).getByText(/– 0?5:0\d\sPM \(best\)$/)
      ).toBeTruthy();
      await screen.unmount();
      at('2026-12-24', 23, 50);
      await open();
      expect(isha().getByText(/^Better before 11:\d\d\sPM$/)).toBeTruthy();
      expect(isha().queryByText(/\(better before\)/)).toBeNull();
    });

    it('Isha names Fajr', async () => {
      at('2026-12-24', 20);
      await open();
      expect(within(screen.getByTestId('will-mark-isha')).getByText(/at Fajr, 05:/)).toBeTruthy();
    });

    it('says nothing in discreet mode: her excused prayers could not', async () => {
      applyServerProfile('u1', { gender: 'female' } as never);
      server.discreet = true;
      await open();
      expect(has('will-mark-dhuhr')).toBe(false);
    });

    it('asks the server again when a prayer’s time ends while the tab is open', async () => {
      at('2026-12-24', 15, 30);
      await open();
      api.request.mockClear();
      at('2026-12-24', 16);
      // The screen reads the clock again on return to the app.
      await act(async () => appState.forEach((l) => l('active')));
      await settle();
      const log = api.request.mock.calls.find((c) => c[0] === '/salat');
      expect(log?.[1].query.closed).toBe('fajr,dhuhr');
    });
  });

  describe('a journey is on', () => {
    const journey = (more = {}) =>
      prefStore.setString(
        PREF_KEYS.musafir,
        JSON.stringify({ active: true, startedAt: '2026-12-22', school: 'majority', ...more })
      );
    beforeEach(() => prefStore.setString(PREF_KEYS.prefsUid, 'u1'));
    afterEach(async () => act(async () => prefStore.remove(PREF_KEYS.musafir)));

    it('says its day and where to end it, and goes when it ends', async () => {
      journey();
      await open(); // 24 December
      const card = within(screen.getByTestId('journey'));
      expect(card.getByText('Musafir · day 3')).toBeTruthy();
      expect(card.getByText(/end it there when you are home/)).toBeTruthy();
      await act(async () => prefStore.setString(PREF_KEYS.musafir, '{"active":false}'));
      expect(has('journey')).toBe(false);
    });

    it.each([
      ['2026-12-23', 'Musafir · day 2'],
      ['2026-12-22', 'Musafir · day 1'],
      ['2026-12-21', null],
    ])('on the past day %s: %s', async (date, text) => {
      journey();
      mockParams = { date };
      await open();
      expect(screen.queryByText(/^Musafir/)?.props.children ?? null).toBe(text);
    });

    it.each([
      ['still at home, before the last prayer there', 'asr', 13, false],
      ['on its way, once that prayer has begun', 'dhuhr', 13, true],
      ['from tomorrow only', 'isha', 20, false],
    ])('the day of setting out: %s', async (_name, startAfter, hour, shown) => {
      journey({ startedAt: '2026-12-24', startAfter });
      at('2026-12-24', hour);
      await open();
      expect(has('journey')).toBe(shown);
    });

    it('shows the same in discreet mode, and without a connection', async () => {
      journey();
      server.discreet = true;
      api.request.mockRejectedValue(new ApiError({ kind: 'network' }));
      await open();
      expect(screen.getByText('Musafir · day 3')).toBeTruthy();
    });

    it("another account's journey is not shown", async () => {
      journey();
      prefStore.setString(PREF_KEYS.prefsUid, 'u2');
      await open();
      expect(has('journey')).toBe(false);
    });
  });

  it('dates left when it was turned off are worded apart from the day-start switch', async () => {
    server.debt = {
      ...server.debt,
      confirmDates: ['2026-12-10', '2026-12-21'],
      autoHeld: ['2026-12-21'],
    };
    await open();
    expect(within(screen.getByTestId('confirm-days')).getByText(/With the Hijri day/)).toBeTruthy();
    const auto = within(screen.getByTestId('confirm-days-auto'));
    expect(auto.getByText(/when you turned off auto-mark/)).toBeTruthy();
    expect(auto.getByTestId('confirm-day-2026-12-21')).toBeTruthy();
    expect(auto.queryByTestId('confirm-day-2026-12-10')).toBeNull();
  });
});

describe('parity rows of P4-14', () => {
  it('a guest on Salat Analytics can go to sign in from there', async () => {
    Object.assign(mockAuth, { status: 'guest', verified: false, user: null });
    await open(SalatAnalyticsScreen);
    // By role: a button inside an accessible group would not be found, nor reached by a screen reader.
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Sign In' })));
    expect(mockPush).toHaveBeenCalledWith('/sign-in');
  });

  it('a guest who taps Done is asked to sign in, and nothing is saved', async () => {
    Object.assign(mockAuth, { status: 'guest', verified: false, user: null });
    setCacheOwner(null);
    await open();
    await fireEvent.press(screen.getByTestId('mark-fajr-completed'));
    expect(screen.getByText('Keep your salat record')).toBeTruthy();
    expect(server.sent).toEqual([]);
    await fireEvent.press(screen.getByText('Create free account'));
    expect(mockPush).toHaveBeenCalledWith('/sign-up');
  });

  it('"How it works" opens on a tap and names only what the app has', async () => {
    await open();
    expect(has('salat-legend')).toBe(false);
    await fireEvent.press(screen.getByTestId('salat-legend-toggle'));
    const legend = within(screen.getByTestId('salat-legend'));
    expect(legend.getByText(/Future salat are locked/)).toBeTruthy();
    expect(legend.queryByText(/Read now|al-Kahf|ʿAṣr school/)).toBeNull();
  });

  it('a closed card says which after-salat ticks are on', async () => {
    server.prayers = {
      fajr: { status: 'completed', tasbeeh: true, ayatulKursi: true },
      dhuhr: { status: 'completed' },
    };
    await open();
    expect(said('details-fajr')).toBe('Fajr: details, Tasbeeh, Ayatul Kursi');
    expect(said('details-dhuhr')).toBe('Dhuhr: details');
  });

  it('a prayer saved as Done before its time is locked but still counted', async () => {
    server.prayers = { isha: { status: 'completed' } };
    await open();
    expect(has('mark-isha-completed')).toBe(false);
    expect(has('details-isha')).toBe(false);
    expect(screen.getByText('1 of 5 prayed')).toBeTruthy();
  });

  it('a prayer joined early keeps its buttons before its time, and so does any with no place saved', async () => {
    server.prayers = { asr: { status: 'completed', jam: 'taqdim' }, isha: { status: 'completed' } };
    await open();
    expect(has('mark-asr-completed')).toBe(true);
    expect(has('mark-isha-completed')).toBe(false);
    await act(async () => clearPlace());
    await settle();
    expect(has('mark-isha-completed')).toBe(true);
  });

  it('at 1 AM Isha of the evening before is still open', async () => {
    at('2026-12-25', 1);
    await open();
    expect(has('mark-isha-completed')).toBe(true);
  });

  it('discreet: an excused prayer is "not yet" until its time, whatever was saved or joined', async () => {
    herDays();
    server.discreet = true;
    server.prayers = {
      asr: { status: 'completed', jam: 'taqdim' },
      isha: { status: 'completed' },
    };
    await open();
    expect(screen.getAllByText('Not yet')).toHaveLength(3);
    expect(screen.getByText('2 of 5 prayed')).toBeTruthy();
    expect(has('mark-asr-completed')).toBe(false);
  });

  it('on a whole Rayhanah day the help is hidden, as on the website', async () => {
    herDays();
    await open();
    expect(screen.getAllByLabelText(/, Excused$/).length).toBeGreaterThanOrEqual(5);
    expect(has('salat-legend-toggle')).toBe(false);
  });
});

describe('discreet mode: every Done prayer is the same short row (owner, 2026-12-27)', () => {
  beforeEach(() => {
    server.discreet = true;
    server.cycle = {
      active: null,
      logs: [{ startDate: '2026-12-18', endDate: '2026-12-22' }],
      partialDays: [{ date: '2026-12-22', excused: ['fajr', 'dhuhr'] }],
      excusedDays: [{ date: '2026-12-22', excused: ['fajr', 'dhuhr'] }],
    };
    server.prayers = {
      asr: { status: 'completed', location: 'mosque', tasbeeh: true },
      maghrib: { status: 'kaza' },
    };
    mockParams = { date: '2026-12-22' };
  });

  it('one she prayed and an excused one read and look the same until a tap', async () => {
    await open();
    const drawn = (id: string, name: string) =>
      JSON.stringify(screen.getByTestId(`prayer-${id}`).toJSON())
        .replaceAll(name, 'X')
        .replaceAll(`prayer-${id}`, 'x');
    expect(said('prayer-asr')).toBe('Asr, Done');
    expect(drawn('asr', 'Asr')).toBe(drawn('fajr', 'Fajr'));
    // Kaza and an unmarked prayer keep their buttons.
    expect(has('mark-maghrib-kaza')).toBe(true);
    expect(has('mark-isha-completed')).toBe(true);
  });

  it('a tap opens her own prayer to change it, and says an excused one has nothing to change', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('prayer-asr'));
    await fireEvent.press(screen.getByTestId('mark-asr-kaza'));
    await settle();
    expect(server.sent[0]?.body).toMatchObject({ prayer: 'asr', status: 'kaza' });

    await fireEvent.press(screen.getByTestId('prayer-fajr'));
    expect(has('mark-fajr-completed')).toBe(false);
    expect(said('prayer-fajr')).toBe('Fajr, Done, Nothing to change for this salat.');
    expect(screen.queryByText(/excused|rayhanah/i)).toBeNull();
    expect(server.sent).toHaveLength(1);
  });

  it('a prayer she marks Done stays open, and folds with its own button', async () => {
    await open();
    server.prayers = { ...server.prayers, isha: { status: 'completed' } };
    await fireEvent.press(screen.getByTestId('mark-isha-completed'));
    await settle();
    expect(has('mark-isha-completed')).toBe(true);
    await fireEvent.press(screen.getByTestId('close-isha'));
    expect(said('prayer-isha')).toBe('Isha, Done');
    expect(has('mark-isha-completed')).toBe(false);
  });

  it('outside discreet mode a Done prayer keeps its card', async () => {
    server.discreet = false;
    await open();
    expect(has('mark-asr-completed')).toBe(true);
  });
});

describe('her days cannot be read', () => {
  beforeEach(() => {
    herDays();
    server.cycleDown = true;
  });
  const failed = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
  const noRetry = () => queryClient().setDefaultOptions({ queries: { retry: false } });
  const before = queryClient().getDefaultOptions();
  afterEach(() => queryClient().setDefaultOptions(before));

  it('a past day asks for a connection: never "Not logged", no buttons', async () => {
    noRetry();
    mockParams = { date: '2026-12-19' };
    await open();
    await failed();
    expect(has('day-waits')).toBe(true);
    expect(screen.getByText('Connect to the internet to see this day.')).toBeTruthy();
    expect(screen.queryAllByLabelText(/Not logged/)).toHaveLength(0);
    expect(screen.queryByText('Not logged')).toBeNull();
    expect(has('mark-fajr-completed')).toBe(false);
    expect(hint('week-day-2026-12-19')).toBeUndefined();
    // Back online: the day as it is.
    server.cycleDown = false;
    await fireEvent.press(screen.getByLabelText('Retry'));
    await settle();
    expect(has('day-waits')).toBe(false);
  });

  it('a server error does not speak of a connection', async () => {
    noRetry();
    server.cycleDown = false;
    server.cycleBroken = true;
    mockParams = { date: '2026-12-19' };
    await open();
    await failed();
    expect(screen.getByText('This day could not be loaded. Please try again.')).toBeTruthy();
    expect(screen.queryByText(/Connect to the internet/)).toBeNull();
  });

  it('the profile is not on this phone yet: a past day is never "Not logged", and Retry asks for it', async () => {
    server.cycleDown = false;
    prefStore.remove(PREF_KEYS.profile);
    mockParams = { date: '2026-12-19' };
    await open();
    expect(has('day-waits')).toBe(true);
    expect(screen.queryAllByLabelText(/Not logged/)).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Retry'));
    expect(mockRetryVerify).toHaveBeenCalled();
    expect(api.request.mock.calls.filter(([p]) => p === '/cycle/summary')).toHaveLength(0);
  });

  it('after Fajr, offline: the day before keeps the answer read that day', async () => {
    noRetry();
    server.cycleDown = false;
    at('2026-12-21', 22);
    server.cycle = {
      active: null,
      logs: [{ startDate: '2026-12-18', endDate: '2026-12-19' }],
      partialDays: [],
      excusedDays: all('2026-12-18', '2026-12-19'),
    };
    await open();
    await screen.unmount();
    server.cycleDown = true;
    at('2026-12-22', 7);
    mockParams = { date: '2026-12-21' };
    await open();
    await failed();
    expect(has('day-waits')).toBe(false);
    expect(has('mark-isha-completed')).toBe(true);
  });

  it('today stays hers to mark', async () => {
    noRetry();
    await open();
    await failed();
    expect(has('day-waits')).toBe(false);
    expect(has('mark-fajr-completed')).toBe(true);
  });

  it('a brother never waits for it', async () => {
    noRetry();
    applyServerProfile('u1', { gender: 'male' } as never);
    mockParams = { date: '2026-12-19' };
    await open();
    expect(has('day-waits')).toBe(false);
    expect(has('mark-fajr-completed')).toBe(true);
  });
});

describe('the statistics when days are excused', () => {
  const one = {
    completed: 4,
    kaza: 0,
    missed: 1,
    mosque: 0,
    tasbeeh: 0,
    currentStreak: 1,
    bestStreak: 2,
  };
  // December so far has 24 days; five of them are hers.
  const stats = (totalDays: number) => ({
    periodDays: 24,
    totalDays,
    totalPossiblePrayers: totalDays * 5,
    prayedTotal: 20,
    completedCount: 20,
    kazaCount: 0,
    missedCount: 5,
    completionRate: 80,
    currentStreak: 1,
    bestStreak: 2,
    fridayCount: 0,
    jumuahAttendedCount: 0,
    debtRepaidCount: 0,
    perPrayer: Object.fromEntries(FIVE.map((id) => [id, one])),
    last7Days: [],
    calendarData: server.week,
    weeklyMosqueTrend: [],
    byWeekday: [],
    missedReasons: {},
  });
  beforeEach(() => {
    herDays();
    server.stats = stats(19);
    server.journey = [
      {
        index: 0,
        from: '2026-12-01',
        to: null,
        days: 19,
        done: 20,
        missed: 5,
        kaza: 0,
        completionRate: 80,
        resetNote: null,
      },
    ];
  });

  it('they are not "days before you started tracking" (web v5.206.0)', async () => {
    await open(SalatAnalyticsScreen);
    expect(has('prayer-heatmap')).toBe(true);
    expect(screen.queryByText(/Showing/)).toBeNull();
    expect(screen.getAllByText('4/19 days prayed')).toHaveLength(5);
  });

  it('her days have a flower in Salat Analytics until she turns it off, and none in discreet mode', async () => {
    const shown = async () => {
      await open(SalatAnalyticsScreen);
      const flower = has('heat-legend-flower');
      await screen.unmount();
      forget();
      return flower;
    };
    prefStore.remove(PREF_KEYS.calendarFlowers);
    expect(await shown()).toBe(true);
    prefStore.setString(PREF_KEYS.calendarFlowers, '0');
    expect(await shown()).toBe(false);
    prefStore.remove(PREF_KEYS.calendarFlowers);
    server.discreet = true;
    expect(await shown()).toBe(false);
  });

  const flowers = (on: boolean) => prefStore.setString(PREF_KEYS.calendarFlowers, on ? '1' : '0');
  it('no note says that days were left out, with her flowers on, off or in discreet mode', async () => {
    for (const [on, discreet] of [
      [true, false],
      [false, false],
      [true, true],
    ] as const) {
      flowers(on);
      server.discreet = discreet;
      await open(SalatAnalyticsScreen);
      expect(has('analytics-summary')).toBe(true);
      expect(screen.queryByText(/Excused days|left out|Rayhanah/)).toBeNull();
      await screen.unmount();
      forget();
    }
  });

  it('a window with no prayer due has no rate, not 0%', async () => {
    server.stats = {
      ...stats(0),
      completionRate: 0,
      completedCount: 0,
      missedCount: 0,
      prayedTotal: 0,
    };
    await open(SalatAnalyticsScreen);
    expect(screen.getByText(/total possible salat over 0 days$/)).toBeTruthy();
  });

  it('a start or reset is still named', async () => {
    server.stats = stats(10);
    await open(SalatAnalyticsScreen);
    expect(screen.getByText(/^Showing 10 of 24 days/)).toBeTruthy();
  });

  it('discreet: no number of days anywhere', async () => {
    server.discreet = true;
    server.stats = stats(10);
    await open(SalatAnalyticsScreen);
    expect(screen.getByText(/^Analytics count only from/)).toBeTruthy();
    expect(screen.getByText(/total possible salat = 80%/)).toBeTruthy();
    expect(screen.queryByText(/10 of|over 10|\/10 |10 days/)).toBeNull();
    await fireEvent.press(screen.getByText('Journey'));
    await settle();
    expect(has('phase-0')).toBe(true);
    expect(screen.queryByText(/19 days/)).toBeNull();
  });

  it.each([
    ['discreet', 'female', true, false],
    ['not discreet', 'female', false, true],
    ["a brother's", 'male', true, true],
  ])(
    'the weekday card and the mosque trend, which would show a day with nothing counted (%s)',
    async (_name, gender, discreet, shown) => {
      applyServerProfile('u1', { gender } as never);
      server.discreet = discreet;
      server.stats = {
        ...stats(19),
        byWeekday: { 4: { completed: 5, kaza: 0, missed: 0, total: 5 } },
        weeklyMosqueTrend: [
          {
            weekStart: '2026-12-23',
            weekEnd: '2026-12-23',
            mosqueCount: 0,
            prayedCount: 0,
            rate: 0,
          },
          {
            weekStart: '2026-12-24',
            weekEnd: '2026-12-24',
            mosqueCount: 1,
            prayedCount: 5,
            rate: 20,
          },
        ],
      };
      await open(SalatAnalyticsScreen);
      expect(has('per-prayer')).toBe(true);
      expect(has('by-weekday')).toBe(shown);
      expect(has('mosque-trend')).toBe(shown);
    }
  );

  it('before her days are known nothing blames her start, and the calendar waits', async () => {
    server.cycleDown = true;
    await open(SalatAnalyticsScreen);
    expect(has('per-prayer')).toBe(true);
    expect(has('prayer-heatmap')).toBe(false);
    expect(screen.queryByText(/Showing|Analytics count only/)).toBeNull();
    expect(screen.queryByText(/19 days/)).toBeNull();
  });
});

describe('the small lights: only for a tap of the person', () => {
  // Lights that start together lie side by side: React must be able to tell them apart.
  let errors: jest.SpyInstance;
  beforeEach(() => {
    errors = jest.spyOn(console, 'error');
  });
  afterEach(() => {
    const twins = errors.mock.calls.filter(([m]) => String(m).includes('same key'));
    errors.mockRestore();
    expect(twins).toEqual([]);
  });

  const hidden = { includeHiddenElements: true };
  const count = (id: string) => screen.queryAllByTestId(id, hidden).length;
  const still = () =>
    expect(['drawn-check', 'ripple', 'card-light', 'fifth-light'].map(count)).toEqual([0, 0, 0, 0]);
  const done = (...ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, { status: 'completed' }]));
  const tap = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  const saved = async () => {
    const runner = mockRunner as { all: <T>(sql: string) => T[] };
    return runner.all<{ n: number }>('SELECT count(*) AS n FROM outbox')[0]!.n;
  };

  // The stand-in server keeps no marks: without a connection they stay in the outbox.
  beforeEach(() =>
    api.request.mockImplementation(async (path: string, opts) => {
      if ((opts?.method ?? 'GET') !== 'GET') throw new ApiError({ kind: 'network' });
      return respond(path, opts);
    })
  );

  it('Done draws the check and one ring, and by then the mark is in the outbox', async () => {
    await open();
    still();
    await tap('mark-dhuhr-completed');
    expect([count('drawn-check'), count('ripple'), count('card-light')]).toEqual([1, 1, 0]);
    expect(count('fifth-light')).toBe(0);
    expect(await saved()).toBe(1);
  });
  it('what was done before the page opened is still, also when all five are', async () => {
    server.prayers = done(...FIVE);
    at('2026-12-24', 20);
    await open();
    expect(screen.getByText('All five salat done', { exact: false })).toBeTruthy();
    still();
  });
  it('the fifth by Done: leaf by leaf and round the arch', async () => {
    server.prayers = done('fajr', 'dhuhr', 'asr', 'maghrib');
    at('2026-12-24', 20);
    await open();
    await tap('mark-isha-completed');
    expect([count('ripple'), count('card-light')]).toEqual([6, 1]);
  });
  // To mark Isha the page is scrolled down and the arch is out of view.
  it('the fifth by Done: the light also goes round the card that was marked, and only that one', async () => {
    server.prayers = done('fajr', 'dhuhr', 'asr', 'maghrib');
    at('2026-12-24', 20);
    await open();
    await tap('mark-isha-completed');
    expect(count('fifth-light')).toBe(1);
    const card = screen.getByTestId('prayer-isha').parent!;
    expect(within(card).getByTestId('fifth-light', hidden)).toBeTruthy();
    expect(within(card).queryByTestId('prayer-maghrib')).toBeNull();
  });
  it('the fifth by Done is kept for Home; taken back, or the fifth as a Kaza, it is not', async () => {
    const waits = () =>
      prefStore.getString(PREF_KEYS.goalLight)?.includes('"salat":"2026-12-24"') === true;
    prefStore.remove(PREF_KEYS.goalLight);
    server.prayers = done('fajr', 'dhuhr', 'asr', 'maghrib');
    at('2026-12-24', 20);
    await open();
    expect(waits()).toBe(false);
    await tap('mark-isha-completed');
    expect(waits()).toBe(true);
    await tap('mark-isha-completed'); // taken back
    expect(waits()).toBe(false);
    await tap('mark-isha-kaza');
    expect(waits()).toBe(false);
  });
  it('the fifth as a Kaza has no light on its card either', async () => {
    server.prayers = done('dhuhr', 'asr', 'maghrib', 'isha');
    at('2026-12-24', 20);
    await open();
    await tap('mark-fajr-kaza');
    expect(screen.getByText('All five salat done', { exact: false })).toBeTruthy();
    still();
  });
  it('reduce animations: the fifth by Done has no light', async () => {
    uiPrefs.setReduceMotion('on');
    try {
      server.prayers = done('fajr', 'dhuhr', 'asr', 'maghrib');
      at('2026-12-24', 20);
      await open();
      await tap('mark-isha-completed');
      expect(screen.getByText('All five salat done', { exact: false })).toBeTruthy();
      expect([count('ripple'), count('card-light'), count('fifth-light')]).toEqual([0, 0, 0]);
    } finally {
      uiPrefs.setReduceMotion('auto');
    }
  });
  it('Kaza, Miss and a mark taken back have no ring and no light', async () => {
    server.prayers = done('dhuhr');
    await open();
    for (const id of ['mark-fajr-kaza', 'mark-fajr-missed', 'mark-dhuhr-completed']) {
      await tap(id);
      still();
    }
  });
  it('discreet mode: a prayer drawn done by the clock is still', async () => {
    herDays();
    server.discreet = true;
    at('2026-12-24', 20);
    await open();
    expect(said('prayer-isha')).toBe('Isha, Done');
    still();
  });
});
