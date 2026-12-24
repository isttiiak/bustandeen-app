import { loadZoneLookup } from '@bustandeen/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';

import { useCalendarPrefs } from '@/features/events/store';
import { useFastingOnHome } from '@/features/home/sections';
import { FastingReminders } from '@/features/notifications/hooks/useFastingReminderSync';
import { chooseSuhoorReminder, resetRemindersForTests } from '@/features/notifications/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { useDiscreet } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { setLang, useLang } from '@/features/settings/langStore';
import { usePrefsSync } from '@/features/settings/prefsSync';
import { zikrStore } from '@/features/zikr/store';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { useUiPrefs } from '@/lib/uiPrefs';
import { resetAppOutboxForTests } from '@/sync/appOutbox';
import { SYNCED_KEYS, type PrefsMap } from '@/sync/prefsSync';
import { setThemeMode, useThemeMode } from '@/theme/ThemeProvider';

// A setting changed on the website reaches what is on the screen and the waiting reminders (P2-14 part B).

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockIds).padStart(12, '0')}`,
}));
jest.mock('@/db/runner', () => ({
  openSqlRunner: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    return helpers.runner(await helpers.openMigrated());
  },
}));
const mockAuth = { status: 'signed_in', verified: true, user: { uid: 'u1' } as { uid: string } };
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
jest.mock('@/features/auth/profile', () => ({
  ...jest.requireActual('@/features/auth/profile'),
  useAccountGender: () => 'female',
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: jest.fn() },
}));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };
const { __phone: phone } = jest.requireMock('expo-notifications') as {
  __phone: { waiting: Map<string, { trigger: { date: Date } }>; shown: boolean; exact: boolean };
};

const DISCREET = PREF_KEYS.discreetMode;
let prefs: PrefsMap = {};
let later = 0;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 40))));

function Probe() {
  usePrefsSync();
  const cal = useCalendarPrefs('BD');
  const seen = {
    theme: useThemeMode(),
    lang: useLang(),
    ui: useUiPrefs(),
    fasting: useFastingOnHome(),
    grid: cal.grid,
    discreet: useDiscreet(),
  };
  return <Text testID="seen">{JSON.stringify(seen)}</Text>;
}
const seen = () => JSON.parse(screen.getByTestId('seen').props.children as string);

/** The person comes back to the app a minute later. */
const comeBack = async () => {
  later += 60_000;
  jest.spyOn(Date, 'now').mockImplementation(() => +new Date() + later);
  await act(async () => {
    const calls = (AppState.addEventListener as jest.Mock).mock.calls;
    calls.forEach(([, l]) => (l as (s: string) => void)('active'));
  });
  await settle();
};

beforeAll(async () => {
  await loadZoneLookup();
});
beforeEach(() => {
  jest.useFakeTimers({
    now: Date.UTC(2027, 1, 10, 6),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'queueMicrotask',
      'nextTick',
      'performance',
    ],
  });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation(() => ({ remove: () => undefined }) as never);
  Object.assign(phone, { shown: true, exact: true });
  phone.waiting.clear();
  resetAppOutboxForTests();
  later = 0;
  prefs = {};
  SYNCED_KEYS.forEach((k) => prefStore.remove(k));
  prefStore.remove(PREF_KEYS.prefsTs);
  prefStore.remove(PREF_KEYS.prefsUid);
  setLang('en');
  setThemeMode('dark');
  setCacheOwner('u1');
  api.request.mockClear();
  api.request.mockImplementation(async (path: string) => {
    if (path === '/user/prefs') return { prefs };
    if (path === '/fasting/history') return { logs: [] };
    return {};
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  queryClient().clear();
  resetRemindersForTests();
  clearPlace();
});

const app = () => (
  <QueryClientProvider client={queryClient()}>
    <Probe />
    <FastingReminders />
  </QueryClientProvider>
);

it('what was changed on the website shows on return, and moves the reminders', async () => {
  savePlace({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' });
  chooseSuhoorReminder(30);
  await render(app());
  await settle();
  expect(seen()).toMatchObject({ theme: 'dark', lang: 'en', fasting: true, discreet: false });
  const id = [...phone.waiting.keys()].sort()[0]!;
  const before = +phone.waiting.get(id)!.trigger.date;

  const t = Date.now() + 30_000;
  prefs = {
    [PREF_KEYS.themeMode]: { v: 'light', t },
    [PREF_KEYS.lang]: { v: 'bn', t },
    [PREF_KEYS.vibration]: { v: '0', t },
    [PREF_KEYS.reduceMotion]: { v: 'on', t },
    [PREF_KEYS.homeSectionsOff]: { v: '["fasting"]', t },
    [PREF_KEYS.calendarGrid]: { v: 'hijri', t },
    [PREF_KEYS.calcMethod]: { v: 'Egyptian', t },
    [PREF_KEYS.tasbihMode]: { v: '1', t },
    [PREF_KEYS.tasbihTarget]: { v: '99', t },
    [PREF_KEYS.zikrHidden]: { v: '["Astaghfirullah"]', t },
    [PREF_KEYS.discreetMode]: { v: '1', t },
  };
  // The first sign-in handed over what the account lacked; from here on, nothing more.
  api.request.mockClear();
  await comeBack();
  expect(seen()).toEqual({
    theme: 'light',
    lang: 'bn',
    ui: { reduceMotion: 'on', vibration: false },
    fasting: false,
    grid: 'hijri',
    discreet: true,
  });
  expect(zikrStore().get()).toMatchObject({ targetOn: true, target: 99 });
  // 19.5 degrees instead of 18: suhoor ends earlier, so its reminder does too.
  expect(+phone.waiting.get(id)!.trigger.date).toBeLessThan(before);
  // Taking a value is not a change of the person's.
  expect(api.request.mock.calls.filter(([, o]) => o?.method === 'PUT')).toEqual([]);
});

it('Night stays on this phone, and is never sent (D45)', async () => {
  setThemeMode('night');
  prefs = { [PREF_KEYS.themeMode]: { v: 'light', t: Date.now() + 1000 } };
  await render(app());
  await settle();
  expect(seen().theme).toBe('night');
  // Another theme goes back to the synced one, and to the website.
  await act(async () => setThemeMode('dark'));
  await act(async () => void (await new Promise((r) => setTimeout(r, 1300))));
  const puts = api.request.mock.calls.filter(([, o]) => o?.method === 'PUT');
  expect(puts.at(-1)![1].body.prefs).toMatchObject({ [PREF_KEYS.themeMode]: { v: 'dark' } });
  expect(JSON.stringify(api.request.mock.calls)).not.toContain('night');
});

it.each<[string, () => unknown, boolean]>([
  ['no connection', () => Promise.reject(new Error('offline')), true],
  ['an empty answer', () => null, true],
  ['an answer without settings', () => ({}), true],
  ['a time that is not a number', () => ({ prefs: { [DISCREET]: { v: '1', t: '5' } } }), true],
  ['a value that is not text', () => ({ prefs: { [DISCREET]: { v: 1, t: 5 } } }), true],
  ['switched on', () => ({ prefs: { [DISCREET]: { v: '1', t: 5 } } }), true],
  ['switched off', () => ({ prefs: { [DISCREET]: { v: '0', t: 5 } } }), false],
  ['never chosen', () => ({ prefs: {} }), false],
])('discreet mode: %s', async (_name, answer, on) => {
  api.request.mockImplementation(async (path: string) => {
    if (path === '/user/prefs') return answer();
    return path === '/fasting/history' ? { logs: [] } : {};
  });
  await render(app());
  await settle();
  expect(seen().discreet).toBe(on);
});
