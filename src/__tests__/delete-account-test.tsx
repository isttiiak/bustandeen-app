import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { AuthUser } from '@/features/auth/logic/backend';
import {
  deleteAccount,
  type DeleteAccountDeps,
  type Proof,
} from '@/features/auth/logic/deleteAccount';
import { DeleteAccountScreen } from '@/features/auth/screens/DeleteAccountScreen';
import { createAuthStore } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { createApiClient } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { PREF_KEYS, type PrefStore } from '@/lib/prefs';
import { wipeAccountPrefs, wipeAccountRows } from '@/sync/wipeAccount';
import { ToastProvider } from '@/ui/Overlays';

import { openMigrated, runner } from '../../jest/sqlite';

// Deleting the account (REL-01): every refusal, the answer that never came, and what stays on the phone.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockRouter = { back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text>,
  };
});

const firebase = (code: string) => Object.assign(new Error('x'), { code });

function setup(
  over: Partial<DeleteAccountDeps> = {},
  remove = async (): Promise<unknown> => ({}),
  proof: Proof = { password: 'pw' }
) {
  const steps: string[] = [];
  const deps: DeleteAccountDeps = {
    reauthenticate: async () => {
      steps.push('reauth');
      return true;
    },
    freshToken: async () => ({}),
    alone: (work) =>
      work(async () => {
        steps.push('server');
        return remove();
      }),
    wipePhone: async (uid) => void steps.push(`wipe ${uid}`),
    signOut: async () => void steps.push('signOut'),
    ...over,
  };
  return { steps, run: () => deleteAccount(deps, 'u1', proof) };
}

describe('deleteAccount', () => {
  it('checks the password, deletes on the server, cleans the phone, then signs out', async () => {
    const t = setup();
    expect(await t.run()).toBeNull();
    expect(t.steps).toEqual(['reauth', 'server', 'wipe u1', 'signOut']);
  });

  it.each([
    ['auth/wrong-password', 'settings.reauthWrongPassword'],
    ['auth/invalid-credential', 'settings.reauthWrongPassword'],
    ['auth/too-many-requests', 'settings.reauthTooManyRequests'],
    ['auth/network-request-failed', 'authSignIn.errNetwork'],
    ['auth/internal-error', 'settings.reauthFailed'],
  ])('stops before the server on %s', async (code, message) => {
    const t = setup({ reauthenticate: () => Promise.reject(firebase(code)) });
    expect(await t.run()).toBe(message);
    expect(t.steps).toEqual([]);
  });

  it('says it was cancelled when Google’s sheet was closed, and deletes nothing', async () => {
    const t = setup({ reauthenticate: async () => false }, undefined, 'google');
    expect(await t.run()).toBe('settings.reauthPopupClosed');
    expect(t.steps).toEqual([]);
  });

  it.each([
    ['auth/user-mismatch', 'app.deleteAccount.otherGoogle'],
    ['auth/invalid-credential', 'settings.reauthFailed'],
    ['google/failed', 'settings.reauthFailed'],
    ['google/no-play-services', 'app.auth.googleNoPlay'],
  ])('never speaks of a password with Google: %s', async (code, message) => {
    const t = setup({ reauthenticate: () => Promise.reject(firebase(code)) }, undefined, 'google');
    expect(await t.run()).toBe(message);
    expect(t.steps).toEqual([]);
  });

  it.each([
    [httpError(409, { error: 'staff_account' }, null), 'settings.toast.deleteBlockedStaff'],
    [httpError(401, { error: 'reauth_required' }, null), 'settings.toast.reauthRequired'],
    [httpError(500, {}, null), 'settings.toast.deleteAccountFailed'],
    [new ApiError({ kind: 'timeout' }), 'settings.toast.deleteAccountFailed'],
    [new ApiError({ kind: 'network' }), 'authSignIn.errNetwork'],
  ])('keeps the phone and the sign-in on %s', async (error, message) => {
    const t = setup({}, () => Promise.reject(error));
    expect(await t.run()).toBe(message);
    expect(t.steps).toEqual(['reauth', 'server']);
  });

  it('finishes when the answer was lost but the login is gone', async () => {
    const t = setup({ freshToken: () => Promise.reject(firebase('auth/user-not-found')) }, () =>
      Promise.reject(new ApiError({ kind: 'timeout' }))
    );
    expect(await t.run()).toBeNull();
    expect(t.steps).toEqual(['reauth', 'server', 'wipe u1', 'signOut']);
  });

  it('does not take a revoked sign-in for a deleted account', async () => {
    const t = setup({ freshToken: () => Promise.reject(firebase('auth/user-token-expired')) }, () =>
      Promise.reject(new ApiError({ kind: 'timeout' }))
    );
    expect(await t.run()).toBe('settings.toast.deleteAccountFailed');
  });

  it('still signs out when the phone could not be cleaned', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const t = setup({ wipePhone: () => Promise.reject(new Error('db')) });
    expect(await t.run()).toBeNull();
    expect(t.steps).toContain('signOut');
    log.mockRestore();
  });
});

describe('api.alone', () => {
  it('waits for calls on their way and refuses new signed-in ones, so nothing recreates the account', async () => {
    const order: string[] = [];
    let finish: () => void = () => undefined;
    const ok = { ok: true, status: 200, headers: { get: () => null }, text: async () => '{}' };
    const client = createApiClient({
      baseUrl: () => 'https://api.test/api',
      session: async () => ({ uid: 'u1', token: 't' }),
      client: () => 'test',
      fetch: (async (url: string) => {
        order.push(url.replace('https://api.test/api', ''));
        if (url.endsWith('/slow')) await new Promise<void>((r) => (finish = r));
        return ok;
      }) as unknown as typeof fetch,
    });
    const slow = client.request('/slow');
    const deleting = client.alone((request) => request('/user/me', { method: 'DELETE' }));
    await expect(client.request('/auth/verify', { method: 'POST' })).rejects.toMatchObject({
      kind: 'signed_out',
    });
    await client.request('/public', { auth: 'none' });
    expect(order).toEqual(['/slow', '/public']);
    finish();
    await slow;
    await deleting;
    expect(order).toEqual(['/slow', '/public', '/user/me']);
    // A failed deletion must not leave the app cut off.
    await expect(client.alone(() => Promise.reject(new Error('no')))).rejects.toThrow('no');
    await client.request('/after');
    expect(order).toContain('/after');
  });
});

describe('what stays on the phone', () => {
  it('removes every row of the account and no one else’s', async () => {
    const db = runner(await openMigrated());
    for (const uid of ['u1', 'u2', 'guest']) {
      db.run(
        `INSERT INTO outbox (id, owner_uid, domain, method, path, body, created_at, state)
         VALUES (?, ?, 'salat', 'POST', '/x', '{}', 1, 'pending')`,
        [`op-${uid}`, uid]
      );
      db.run(
        `INSERT INTO query_cache (owner_uid, key, data, updated_at) VALUES (?, 'k', '{}', 1)`,
        [uid]
      );
      db.run(
        `INSERT INTO cycle_cache (owner_uid, key, data, updated_at) VALUES (?, 'days', '{}', 1)`,
        [uid]
      );
      db.run(
        `INSERT INTO zikr_day (owner_uid, day, zikr_type, updated_at) VALUES (?, '2026-12-14', 'SubhanAllah', 1)`,
        [uid]
      );
      db.run(
        `INSERT INTO zikr_unsent (owner_uid, day, zikr_type) VALUES (?, '2026-12-14', 'SubhanAllah')`,
        [uid]
      );
    }
    wipeAccountRows(db, 'u1');
    for (const table of ['outbox', 'query_cache', 'cycle_cache', 'zikr_day', 'zikr_unsent']) {
      const left = db.all<{ o: string }>(`SELECT owner_uid AS o FROM ${table} ORDER BY owner_uid`);
      expect(left.map((r) => r.o)).toEqual(['guest', 'u2']);
    }
  });

  it('forgets the account in the preferences and keeps the settings of the phone', () => {
    const saved = new Map<string, string>([
      [PREF_KEYS.profile, '{"uid":"u1","gender":"female"}'],
      [PREF_KEYS.zikrAccount, '{"uid":"u1"}'],
      [PREF_KEYS.zikrGuestKept, 'u1:abc'],
      [PREF_KEYS.kazaNoteSeen, '["u1","u2"]'],
      [PREF_KEYS.salatDhikrCredited, '{"date":"2026-12-14","credited":{}}'],
      [PREF_KEYS.lang, 'bn'],
    ]);
    const store: PrefStore = {
      getString: (k) => saved.get(k),
      setString: (k, v) => void saved.set(k, v),
      remove: (k) => void saved.delete(k),
    };
    wipeAccountPrefs('u1', store);
    expect([...saved]).toEqual([
      [PREF_KEYS.kazaNoteSeen, '["u2"]'],
      [PREF_KEYS.lang, 'bn'],
    ]);
  });
});

describe('the screen', () => {
  beforeAll(() => setLang('en'));
  beforeEach(() => jest.clearAllMocks());

  async function open(user: AuthUser | null) {
    let push: (u: AuthUser | null) => void = () => undefined;
    const remove = jest.fn(async (_b: unknown, _uid: string, proof: Proof) => {
      if (proof !== 'google' && proof.password === 'wrong')
        return 'settings.reauthWrongPassword' as const;
      push(null);
      return null;
    });
    const store = createAuthStore({
      backend: {
        onUser: (cb) => {
          push = cb;
          return () => undefined;
        },
        signIn: async () => undefined,
        signOut: async () => undefined,
        reauthenticate: async () => undefined,
        google: { signIn: async () => true, reauthenticate: async () => true },
        refresh: async () => null,
        session: async () => null,
      },
      verify: async () => undefined,
      remove,
    });
    store.start();
    push(user);
    await render(
      <ToastProvider>
        <DeleteAccountScreen store={store} />
      </ToastProvider>
    );
    return { remove };
  }
  const ayesha: AuthUser = { uid: 'u1', email: 'a@example.com', emailVerified: true };

  it('asks for a yes and the password, shows a refusal, then goes Home', async () => {
    const { remove } = await open(ayesha);
    expect(screen.getByText('a@example.com')).toBeOnTheScreen();
    expect(screen.getByText('This cannot be undone.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('delete-account-continue'));
    expect(remove).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('delete-account-password'), 'wrong');
    await fireEvent.press(screen.getByTestId('delete-account-submit'));
    expect(await screen.findByText('Incorrect password. Please try again.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('delete-account-password'), 'right');
    await fireEvent.press(screen.getByTestId('delete-account-submit'));
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(screen.getByText('Your account has been deleted.')).toBeOnTheScreen();
    expect(screen.queryByText('to /sign-in')).toBeNull();
  });

  it('a Google account verifies with Google, and is never asked for a password', async () => {
    const { remove } = await open({ ...ayesha, methods: ['google'] });
    await fireEvent.press(screen.getByTestId('delete-account-continue'));
    expect(screen.queryByTestId('delete-account-password')).toBeNull();
    await fireEvent.press(screen.getByTestId('delete-account-google'));
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(remove.mock.calls[0]?.[2]).toBe('google');
  });

  it('with both ways to sign in, the person chooses', async () => {
    const { remove } = await open({ ...ayesha, methods: ['password', 'google'] });
    await fireEvent.press(screen.getByTestId('delete-account-continue'));
    expect(screen.getByTestId('delete-account-password')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Google'));
    await fireEvent.press(screen.getByTestId('delete-account-google'));
    await waitFor(() => expect(remove).toHaveBeenCalled());
    expect(remove.mock.calls[0]?.[2]).toBe('google');
  });

  it('sends a guest to sign in', async () => {
    await open(null);
    expect(screen.getByText('to /sign-in')).toBeOnTheScreen();
  });
});
