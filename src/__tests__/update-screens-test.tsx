import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, BackHandler, Linking } from 'react-native';

import { UpdateGate } from '@/features/update/components/UpdateGate';
import { UpdateNotice } from '@/features/update/components/UpdateNotice';
import { STORE_URL } from '@/features/update/logic/config';
import { resetUpdateCheckForTests, useUpdateCheck } from '@/features/update/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { appOutbox, flushAppOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';
import { Text } from '@/ui/Text';

// P2-15: the three states on the app's own outbox. The build is given as in a development build.

let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-00000${++mockIds}` }));
jest.mock('@/db/runner', () => ({
  openSqlRunner: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    return helpers.runner(await helpers.openMigrated());
  },
}));
const mockAuth = { status: 'signed_in', verified: true, user: { uid: 'u1' } };
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
jest.mock('@/features/auth/signOutSync', () => ({
  appSignOutSync: {
    summarise: async (uid: string) => {
      const o = await jest.requireActual('@/sync/appOutbox').appOutbox();
      return { total: o.allUnsent(uid).length };
    },
  },
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: jest.fn() },
}));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

let android: Record<string, unknown> | null = {};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const writes = () => api.request.mock.calls.filter(([p]) => p === '/test');
const queue = async () => {
  const o = await appOutbox();
  o.enqueue({ ownerUid: 'u1', domain: 'test', method: 'POST', path: '/test', body: { a: 1 } });
  await flushAppOutbox();
  return o;
};

function Root() {
  useUpdateCheck();
  return (
    <>
      <UpdateNotice />
      <Text testID="below">screens</Text>
      <UpdateGate />
    </>
  );
}
let change: (s: string) => void;
const comeBack = async () => {
  await act(async () => {
    change('background');
    change('active');
  });
  await settle();
};

const envBuild = process.env.EXPO_PUBLIC_DEV_BUILD_NUMBER;
beforeEach(() => {
  process.env.EXPO_PUBLIC_DEV_BUILD_NUMBER = '5';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, l) => {
    change = l as typeof change;
    return { remove: () => undefined } as never;
  });
  resetAppOutboxForTests();
  prefStore.remove(PREF_KEYS.appConfig);
  prefStore.remove(PREF_KEYS.updateHintClosed);
  mockAuth.status = 'signed_in';
  setLang('en');
  api.request.mockReset();
  api.request.mockImplementation(async (path: string) => {
    if (path !== '/app/config') return {};
    if (!android) throw new Error('offline');
    return { ok: true, android };
  });
});
afterEach(() => {
  resetUpdateCheckForTests();
  jest.restoreAllMocks();
  if (envBuild === undefined) delete process.env.EXPO_PUBLIC_DEV_BUILD_NUMBER;
  else process.env.EXPO_PUBLIC_DEV_BUILD_NUMBER = envBuild;
});

it('update needed: covers the app, keeps the writes, and opens only our own store page', async () => {
  android = { minBuild: 10, latestBuild: 10, storeUrl: 'https://evil.example/app.apk' };
  await render(<Root />);
  await settle();
  expect(api.request.mock.calls[0]).toEqual(['/app/config', { auth: 'none' }]);
  expect(screen.getByText('Time for an update')).toBeTruthy();
  // The screens below are still there with whatever was typed in them.
  expect(screen.getByTestId('below', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('update-waiting')).toBeNull();

  const open = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no app'));
  await fireEvent.press(screen.getByTestId('update-open-store'));
  await settle();
  expect(screen.getByText('Google Play could not be opened. Please try again.')).toBeTruthy();
  open.mockResolvedValue(undefined);
  await fireEvent.press(screen.getByTestId('update-open-store'));
  await settle();
  expect(open.mock.calls).toEqual([[STORE_URL], [STORE_URL]]);
  expect(screen.queryByText(/could not be opened/)).toBeNull();

  const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => undefined);
  await fireEvent(screen.getByTestId('update-needed'), 'requestClose');
  expect(exit).toHaveBeenCalledTimes(1);

  const o = await queue();
  expect(writes()).toEqual([]);
  expect(o.allUnsent('u1')).toHaveLength(1);
  // The server supports this build again: the app opens and the write goes out.
  android = { minBuild: 5, latestBuild: 10 };
  await comeBack();
  expect(screen.queryByTestId('update-needed')).toBeNull();
  expect(writes()).toHaveLength(1);
  expect(o.allUnsent('u1')).toEqual([]);
});

it('says so when changes are waiting', async () => {
  android = null;
  api.request.mockImplementationOnce(async () => Promise.reject(new Error('offline')));
  const o = await appOutbox();
  o.enqueue({ ownerUid: 'u1', domain: 'test', method: 'POST', path: '/test', body: {} });
  android = { minBuild: 10, latestBuild: 10 };
  api.request.mockReset();
  api.request.mockImplementation(async () => ({ android }));
  setLang('bn');
  await render(<Root />);
  await settle();
  expect(screen.getByTestId('update-waiting')).toBeTruthy();
  expect(screen.getByText('আপডেট করার সময় হয়েছে')).toBeTruthy();
});

it('maintenance: a notice on Home, writes wait and go out when it is over', async () => {
  android = { maintenance: true, message: { en: 'Back at 2 AM.', bn: '' } };
  await render(<Root />);
  await settle();
  expect(screen.getByText('Back at 2 AM.')).toBeTruthy();
  expect(screen.queryByTestId('update-needed')).toBeNull();
  // Our words exist in English only: Bangla gets the app's own text.
  await act(async () => setLang('bn'));
  expect(screen.getByText(/আপনি যা চিহ্নিত করবেন তা এই ফোনে সংরক্ষিত থাকবে/)).toBeTruthy();
  const o = await queue();
  expect(writes()).toEqual([]);
  android = {};
  await comeBack();
  expect(screen.queryByTestId('home-maintenance')).toBeNull();
  expect(writes()).toHaveLength(1);
  expect(o.allUnsent('u1')).toEqual([]);
});

it('a guest is not told that marks are sent', async () => {
  mockAuth.status = 'guest';
  android = { maintenance: true };
  await render(<Root />);
  await settle();
  expect(screen.getByText(/Signing in may not work/)).toBeTruthy();
});

it('a newer version: a hint that can be closed; maintenance goes first', async () => {
  android = { latestBuild: 9, latestVersion: '1.1.0' };
  setLang('bn');
  await render(<Root />);
  await settle();
  expect(screen.getByText('সংস্করণ ১.১.০ Google Play-তে আছে।')).toBeTruthy();
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await fireEvent.press(screen.getByTestId('new-version-open'));
  expect(open).toHaveBeenCalledWith(STORE_URL);
  await fireEvent.press(screen.getByTestId('new-version-close'));
  expect(screen.queryByTestId('home-new-version')).toBeNull();
});

it('offline: the app opens as usual and writes are tried', async () => {
  android = null;
  await render(<Root />);
  await settle();
  expect(screen.queryByTestId('update-needed')).toBeNull();
  await queue();
  expect(writes()).toHaveLength(1);
});
