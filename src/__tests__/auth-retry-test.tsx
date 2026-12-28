import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { AuthUser } from '@/features/auth/logic/backend';
import {
  FIRST_RETRIES_MS,
  RETRY_VERIFY_MS,
  createAuthStore,
  useAuthStart,
} from '@/features/auth/store';
import { ApiError } from '@/lib/api/errors';

const user: AuthUser = { uid: 'u1', email: 'a@example.com', emailVerified: true };

async function mount(start: AuthUser | null) {
  const net = { online: false };
  const verify = jest.fn(async () => {
    if (!net.online) throw new ApiError({ kind: 'network' });
  });
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        cb(start);
        return () => undefined;
      },
      signIn: async () => undefined,
      signOut: async () => undefined,
      reauthenticate: async () => undefined,
      refresh: async () => null,
      session: async () => null,
    },
    verify,
  });
  const hook = await renderHook(() => useAuthStart(store));
  const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  await wait(0);
  return { net, verify, store, hook, wait };
}

describe('sign-in check after an offline start', () => {
  const state = AppState.currentState;
  beforeEach(() => {
    jest.useFakeTimers();
    AppState.currentState = 'active';
  });
  afterEach(() => {
    jest.useRealTimers();
    AppState.currentState = state;
  });

  it('goes through once the network is back, with the app left open', async () => {
    const t = await mount(user);
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: false });
    // Soon at first, then every half minute.
    let calls = 1;
    for (const ms of [...FIRST_RETRIES_MS, RETRY_VERIFY_MS, RETRY_VERIFY_MS]) {
      await t.wait(ms - 1000);
      expect(t.verify).toHaveBeenCalledTimes(calls);
      await t.wait(1000);
      expect(t.verify).toHaveBeenCalledTimes((calls += 1));
    }
    t.net.online = true;
    await t.wait(RETRY_VERIFY_MS);
    expect(t.store.get().verified).toBe(true);
    await t.wait(10 * RETRY_VERIFY_MS);
    expect(t.verify).toHaveBeenCalledTimes(calls + 1);
  });

  it('goes through seconds after one bad moment on the network', async () => {
    const t = await mount(user);
    t.net.online = true;
    await t.wait(3_000);
    expect(t.store.get().verified).toBe(true);
  });

  it('does not run in the background, for a guest, or after unmounting', async () => {
    const t = await mount(user);
    AppState.currentState = 'background';
    await t.wait(5 * RETRY_VERIFY_MS);
    expect(t.verify).toHaveBeenCalledTimes(1);
    AppState.currentState = 'active';
    await t.hook.unmount();
    await t.wait(5 * RETRY_VERIFY_MS);
    expect(t.verify).toHaveBeenCalledTimes(1);

    const guest = await mount(null);
    await guest.wait(5 * RETRY_VERIFY_MS);
    expect(guest.verify).not.toHaveBeenCalled();
  });
});
