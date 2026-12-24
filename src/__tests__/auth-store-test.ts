import { signInErrorKey } from '@/features/auth/logic/errors';
import type { AuthUser } from '@/features/auth/logic/backend';
import { createAuthStore } from '@/features/auth/store';
import { ApiError, httpError } from '@/lib/api/errors';

const ayesha: AuthUser = { uid: 'u1', email: 'a@example.com', emailVerified: true };
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(verify: (uid: string) => Promise<unknown>) {
  let push: (u: AuthUser | null) => void = () => undefined;
  const signOut = jest.fn(async () => push(null));
  const signIn = jest.fn(async () => undefined);
  const spy = jest.fn(verify);
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        push = cb;
        return () => undefined;
      },
      signIn,
      signOut,
      reauthenticate: async () => undefined,
      refresh: async () => null,
      session: async () => null,
    },
    verify: spy,
  });
  store.start();
  return { store, signOut, signIn, verify: spy, push: (u: AuthUser | null) => push(u) };
}

describe('auth store', () => {
  it('renders from the local session and verifies in the background', async () => {
    const t = setup(async () => ({ ok: true }));
    expect(t.store.get().status).toBe('loading');
    t.push(ayesha);
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: false });
    await flush();
    expect(t.store.get().verified).toBe(true);
    expect(t.verify).toHaveBeenCalledTimes(1);
  });

  it('never asks the server about an unconfirmed email', async () => {
    const t = setup(async () => ({}));
    t.push({ ...ayesha, emailVerified: false });
    await flush();
    expect(t.store.get().status).toBe('unverified');
    expect(t.verify).not.toHaveBeenCalled();
  });

  it.each([
    new ApiError({ kind: 'network' }),
    new ApiError({ kind: 'timeout' }),
    new ApiError({ kind: 'config' }),
    httpError(429, {}, null),
    httpError(503, {}, null),
  ])('keeps the sign-in on %s and tries again later', async (error) => {
    let fail = true;
    const t = setup(async () => {
      if (fail) throw error;
    });
    t.push(ayesha);
    await flush();
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: false });
    expect(t.signOut).not.toHaveBeenCalled();
    fail = false;
    await t.store.retryVerify();
    expect(t.store.get().verified).toBe(true);
  });

  it('ends the sign-in on a real refusal and says why', async () => {
    const t = setup(async () => {
      throw httpError(403, { error: 'account_disabled' }, null);
    });
    t.push(ayesha);
    await flush();
    expect(t.signOut).toHaveBeenCalledTimes(1);
    expect(t.store.get()).toMatchObject({ status: 'guest', user: null, ended: 'disabled' });
  });

  it("a late refusal for the first account leaves the second one's sign-in alone", async () => {
    let reject: (e: unknown) => void = () => undefined;
    const t = setup((uid) =>
      uid === 'u1' ? new Promise((_, r) => (reject = r)) : Promise.resolve({})
    );
    t.push(ayesha);
    t.push({ ...ayesha, uid: 'u2' });
    reject(httpError(401, {}, null));
    await flush();
    expect(t.signOut).not.toHaveBeenCalled();
    expect(t.store.get()).toMatchObject({ user: { uid: 'u2' }, verified: true });
  });

  it('trims the email and leaves the password as typed', async () => {
    const t = setup(async () => ({}));
    await t.store.signIn(' a@example.com ', ' pw ');
    expect(t.signIn).toHaveBeenCalledWith('a@example.com', ' pw ');
  });

  it('maps errors like the website', () => {
    expect(signInErrorKey({ code: 'auth/wrong-password' })).toBe('authSignIn.errInvalidCredential');
    expect(signInErrorKey({ code: 'auth/network-request-failed' })).toBe('authSignIn.errNetwork');
    expect(signInErrorKey(null)).toBe('authSignIn.errGeneric');
  });
});
