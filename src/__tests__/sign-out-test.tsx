import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type { AuthUser } from '@/features/auth/logic/backend';
import { saveBeforeSignOut, type Unsynced } from '@/features/auth/logic/signOutSync';
import { SignInScreen } from '@/features/auth/screens/SignInScreen';
import { authStore, useAuthStart } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { createZikrRepo, type SqlRunner } from '@/features/zikr/data/repo';
import { zikrToday } from '@/features/zikr/logic/day';
import { useZikrSync } from '@/features/zikr/sync';
import { ApiError, httpError } from '@/lib/api/errors';
import { appOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';
import { createOutboxRepo } from '@/sync/outbox/repo';
import { ToastProvider } from '@/ui/Overlays';

import { openMigrated, runner } from '../../jest/sqlite';

// The sign-out dialog (F-02, web `signOutSync.ts` and `Navbar.tsx`) on the real outbox and zikr tables.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockId = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `op-${String(++mockId).padStart(8, '0')}`,
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/features/auth/components/GenderCard', () => ({ GenderCard: () => null }));
let mockDb: SqlRunner;
jest.mock('@/db/runner', () => ({ openSqlRunner: async () => mockDb }));
jest.mock('@/features/zikr/data/sqlite', () => ({ openZikrDatabase: async () => mockDb }));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  setSessionProvider: jest.fn(),
  api: { request: (...args: unknown[]) => mockRequest(...args) },
}));
let mockPush: (u: AuthUser | null) => void = () => undefined;
const mockSignOut = jest.fn(async () => mockPush(null));
jest.mock('@/platform/firebaseAuth', () => ({
  firebaseBackend: {
    onUser: (cb: (u: AuthUser | null) => void) => {
      mockPush = cb;
      return () => undefined;
    },
    signOut: () => mockSignOut(),
    session: async () => null,
    refresh: async () => null,
  },
}));

const ME: AuthUser = { uid: 'u1', email: 'a@example.com', emailVerified: true };
const offline = () => Promise.reject(new ApiError({ kind: 'network' }));
/** Server answers: `writes` for queued writes, `verify` for the sign-in check; reads find nothing. */
function server({ writes = async () => ({ ok: true }), verify = async () => ({ ok: true }) } = {}) {
  mockRequest.mockImplementation((path: string, opts?: { opId?: string }) => {
    if (opts?.opId) return writes();
    if (path === '/auth/verify') return verify();
    return Promise.reject(httpError(404, {}, null));
  });
}
const sentWrites = () =>
  mockRequest.mock.calls.filter(([, o]) => (o as { opId?: string } | undefined)?.opId);
const settle = (ms = 0) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

function App() {
  useAuthStart();
  useZikrSync();
  return <SignInScreen store={authStore()} />;
}

const queueFajr = (ownerUid = 'u1') =>
  createOutboxRepo(mockDb).insert(
    {
      ownerUid,
      domain: 'salat',
      method: 'PATCH',
      path: '/salat/prayer',
      body: { prayer: 'fajr', status: 'completed', date: '2026-12-20' },
    },
    `op-fajr-${ownerUid}`,
    Date.now()
  );
const count = (n: number) => {
  for (let i = 0; i < n; i++) {
    createZikrRepo(mockDb, 'u1').increment(zikrToday(new Date()), 'SubhanAllah', Date.now());
  }
};
const waitingOps = () => createOutboxRepo(mockDb).allUnsent('u1');

const queries = new QueryClient();
afterEach(() => {
  queries.clear();
  // Its retry timer too.
  resetAppOutboxForTests();
});

async function openDialog() {
  await render(
    <QueryClientProvider client={queries}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </QueryClientProvider>
  );
  await act(async () => mockPush(ME));
  await settle(20);
}
const pressSignOut = async () => {
  await fireEvent.press(screen.getByTestId('sign-out'));
  await waitFor(() => expect(screen.getByText('Sign Out?')).toBeOnTheScreen());
};

beforeEach(async () => {
  setLang('en');
  jest.clearAllMocks();
  resetAppOutboxForTests();
  mockDb = runner(await openMigrated());
  server();
});

describe('sign-out dialog', () => {
  it('nothing unsynced: asks once, and cancel changes nothing', async () => {
    await openDialog();
    await pressSignOut();
    expect(
      screen.getByText('Everything is saved to your account. You can sign back in any time.')
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('sign-out-save')).toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('sign-out-cancel'));
    expect(mockSignOut).not.toHaveBeenCalled();
    await pressSignOut();
    await fireEvent.press(screen.getByTestId('sign-out-confirm'));
    await settle();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('unsynced: names what waits, sends all of it, then signs out', async () => {
    server({ writes: offline });
    await openDialog();
    count(5);
    queueFajr();
    queueFajr('someone-else');
    await pressSignOut();
    expect(screen.getByText(/5 zikr counts, 1 other change\./)).toBeOnTheScreen();
    expect(screen.getByText(/they wait on this phone/)).toBeOnTheScreen();
    server();
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(
      sentWrites()
        .map(([path]) => path as string)
        .sort()
    ).toEqual(['/salat/prayer', '/zikr/increment/batch']);
    expect(waitingOps()).toEqual([]);
    expect(createOutboxRepo(mockDb).allUnsent('someone-else')).toHaveLength(1);
  });

  it('offline: stays signed in, says so, keeps everything, and saves on the next try at once', async () => {
    server({ writes: offline, verify: offline });
    await openDialog();
    count(2);
    queueFajr();
    await pressSignOut();
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    await waitFor(() =>
      expect(
        screen.getByText('They could not be saved. Check your connection and try again.')
      ).toBeOnTheScreen()
    );
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(screen.getByText(/2 zikr counts, 1 other change\./)).toBeOnTheScreen();
    // The network is back: the sign-in is confirmed first, then everything goes.
    server();
    await fireEvent.press(screen.getByText('Try saving again'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(waitingOps()).toEqual([]);
  });

  it('a failed save: a write backing off is tried again now, and signing out anyway keeps it', async () => {
    server({ writes: () => Promise.reject(httpError(503, {}, null)) });
    await openDialog();
    queueFajr();
    await pressSignOut();
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    await screen.findByText('Try saving again');
    expect(sentWrites()).toHaveLength(1);
    expect(waitingOps()[0]?.nextAttemptAt).not.toBeNull();
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    await waitFor(() => expect(sentWrites()).toHaveLength(2));
    await screen.findByText('Try saving again');
    await fireEvent.press(screen.getByTestId('sign-out-anyway'));
    await settle();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(waitingOps()).toHaveLength(1);
    // Nobody is signed in: nothing more goes out.
    await (await appOutbox()).flush();
    expect(sentWrites()).toHaveLength(2);
  });

  it('a change the server refuses for good no longer waits, and the person is told', async () => {
    server({ writes: () => Promise.reject(httpError(400, {}, null)) });
    await openDialog();
    queueFajr();
    await pressSignOut();
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Some changes could not be saved to your account.')).toBeOnTheScreen();
  });

  it('one refused and one still waiting: both are said in the dialog', async () => {
    server({ writes: offline });
    await openDialog();
    count(1);
    queueFajr();
    await pressSignOut();
    let n = 0;
    server({ writes: () => Promise.reject(httpError(n++ === 0 ? 400 : 503, {}, null)) });
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    expect(
      await screen.findByText(/^Some changes could not be saved to your account\. They could not/)
    ).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(waitingOps()).toHaveLength(1);
    // The next try sends the rest; the refusal is still told.
    server();
    await fireEvent.press(screen.getByTestId('sign-out-save'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Some changes could not be saved to your account.')).toBeOnTheScreen();
  });

  it('adds up taps, taken-back taps and a batch already queued', async () => {
    server({ writes: offline });
    await openDialog();
    const day = zikrToday(new Date());
    createOutboxRepo(mockDb).insert(
      {
        ownerUid: 'u1',
        domain: 'zikr',
        method: 'POST',
        path: '/zikr/increment/batch',
        body: { increments: [{ amount: 12 }, { amount: -2 }] },
      },
      'op-queued-1',
      Date.now()
    );
    count(3);
    mockDb.run(
      `INSERT INTO zikr_unsent (owner_uid, day, zikr_type, amount, untimed_amount) VALUES ('u1', ?, 'Alhamdulillah', -4, 0)`,
      [day]
    );
    await pressSignOut();
    expect(screen.getByText(/21 zikr counts\./)).toBeOnTheScreen();
  });

  it('zikr refused earlier: does not say that everything is saved', async () => {
    await openDialog();
    const outbox = createOutboxRepo(mockDb);
    outbox.insert(
      {
        ownerUid: 'u1',
        domain: 'zikr',
        method: 'POST',
        path: '/zikr/increment/batch',
        body: { increments: [{ amount: 3 }] },
      },
      'op-refused',
      Date.now()
    );
    outbox.close('op-refused', 'failed', 'HTTP 400', 0);
    await pressSignOut();
    expect(
      screen.getAllByText('Some zikr could not be saved to your account. It is kept on this phone.')
        .length
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Everything is saved/)).toBeNull();
  });

  it('is in Bangla, with Bangla numerals', async () => {
    server({ writes: offline });
    await openDialog();
    count(5);
    await act(async () => setLang('bn'));
    await fireEvent.press(screen.getByTestId('sign-out'));
    await waitFor(() => expect(screen.getByText(/৫টি যিকিরের গণনা/)).toBeOnTheScreen());
    expect(screen.getByText('সংরক্ষণ করে সাইন আউট করুন')).toBeOnTheScreen();
  });
});

describe('saveBeforeSignOut', () => {
  const waits: Unsynced = { zikrCounts: 5, changes: 0, total: 5, refusedZikr: false };

  it('does not wait for ever when a request hangs', async () => {
    const left = await saveBeforeSignOut(
      { summarise: async () => waits, send: () => new Promise(() => {}) },
      'u1',
      150
    );
    expect(left).toEqual(waits);
  });
});
