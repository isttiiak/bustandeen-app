import { saveGender } from '@/features/auth/api/gender';
import { verifyAccount } from '@/features/auth/api/verify';
import type { AuthUser } from '@/features/auth/logic/backend';
import { deleteAccount } from '@/features/auth/logic/deleteAccount';
import * as authModule from '@/features/auth/store';
import { createAuthStore } from '@/features/auth/store';
import { createApiClient } from '@/lib/api/client';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { wipeAccountPrefs } from '@/sync/wipeAccount';

// The server's answer to a sign-in can come after the person has left: nothing of that account may be written to the
// phone then (its gender, its Hijri choice, when its day starts), nor over what belongs to the next one.

/** The outbox opens when the test says so: the Hijri and day-start copies wait for it before they write. */
let mockOutbox: Promise<unknown>;
jest.mock('@/sync/appOutbox', () => ({
  appOutbox: () => mockOutbox,
  beforeSending: jest.fn(),
  queueAccount: () => null,
  useAppOutbox: jest.fn(),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

const flush = () => new Promise((r) => setTimeout(r, 0));
function later<T>() {
  let resolve: (v: T) => void = () => undefined;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const KEYS = [
  PREF_KEYS.profile,
  PREF_KEYS.hijriOffset,
  PREF_KEYS.hijriManual,
  'bustandeen_day_start_mode',
] as const;
const kept = () => KEYS.map((k) => prefStore.getString(k));
const NOTHING = [undefined, undefined, undefined, undefined];

const A = { gender: 'female', hijriOffset: 1, hijriManual: true, dayStartMode: 'midnight' };
const B = { gender: 'male', hijriOffset: -1, hijriManual: true, dayStartMode: 'maghrib' };
const A_KEPT = ['{"uid":"a","gender":"female"}', '1', '1', 'midnight'];
const B_KEPT = ['{"uid":"b","gender":"male"}', '-1', '1', 'maghrib'];

const person = (uid: string): AuthUser => ({ uid, email: null, emailVerified: true });

function setup() {
  let push: (u: AuthUser | null) => void = () => undefined;
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        push = cb;
        return () => undefined;
      },
      signIn: async () => undefined,
      signOut: async () => push(null),
      reauthenticate: async () => undefined,
      refresh: async () => null,
      session: async () => null,
    },
    verify: verifyAccount,
  });
  store.start();
  return { store, signIn: (uid: string) => push(person(uid)) };
}

const idle = { unsent: () => 0 };
beforeEach(() => {
  KEYS.forEach((k) => prefStore.remove(k));
  mockOutbox = Promise.resolve(idle);
  api.request.mockReset();
});

describe('the answer to a sign-in', () => {
  it('is copied to the phone while the person is signed in', async () => {
    api.request.mockResolvedValue({ user: A });
    const t = setup();
    t.signIn('a');
    await flush();
    expect(kept()).toEqual(A_KEPT);
    expect(t.store.get().verified).toBe(true);
  });

  it('is dropped after a sign-out', async () => {
    const answer = later<unknown>();
    api.request.mockReturnValue(answer.promise);
    const t = setup();
    t.signIn('a');
    await t.store.signOut();
    answer.resolve({ user: A });
    await flush();
    expect(kept()).toEqual(NOTHING);
    expect(t.store.get().status).toBe('guest');
  });

  it('is dropped when somebody else has signed in, whose own answer stays', async () => {
    const first = later<unknown>();
    api.request.mockImplementation((_p: string, o: { asUid: string }) =>
      o.asUid === 'a' ? first.promise : Promise.resolve({ user: B })
    );
    const t = setup();
    t.signIn('a');
    t.signIn('b');
    await flush();
    expect(kept()).toEqual(B_KEPT);
    first.resolve({ user: A });
    await flush();
    expect(kept()).toEqual(B_KEPT);
  });

  it.each(['signed out', 'another account'])(
    'is looked at again after the wait for the outbox: %s',
    async (what) => {
      const opening = later<unknown>();
      mockOutbox = opening.promise;
      api.request.mockImplementation((_p: string, o: { asUid: string }) =>
        o.asUid === 'a' ? Promise.resolve({ user: A }) : new Promise(() => undefined)
      );
      const t = setup();
      t.signIn('a');
      await flush();
      if (what === 'signed out') await t.store.signOut();
      else t.signIn('b');
      opening.resolve(idle);
      await flush();
      expect(kept().slice(1)).toEqual(NOTHING.slice(1));
    }
  );

  it('leaves no profile of an account that is deleted while it is on its way', async () => {
    const answer = later<Response>();
    const session = { uid: 'a', token: 't' };
    const client = createApiClient({
      baseUrl: () => 'http://localhost/api',
      client: () => 'test',
      session: async () => session,
      fetch: async (url: string) =>
        url.endsWith('/auth/verify')
          ? answer.promise
          : ({ ok: true, status: 200, headers: new Headers(), text: async () => '{}' } as Response),
    } as unknown as Parameters<typeof createApiClient>[0]);
    api.request.mockImplementation(client.request);
    const t = setup();
    t.signIn('a');
    await flush();
    const gone = deleteAccount(
      {
        reauthenticate: async () => true,
        freshToken: async () => ({}),
        alone: (work) =>
          client.alone((request) => work(() => request('/user/me', { method: 'DELETE' }))),
        wipePhone: async (uid) => wipeAccountPrefs(uid),
        signOut: () => t.store.signOut(),
      },
      'a',
      { password: 'pw' }
    );
    answer.resolve({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ user: A }),
    } as Response);
    expect(await gone).toBeNull();
    await flush();
    expect(prefStore.getString(PREF_KEYS.profile)).toBeUndefined();
    expect(t.store.get().status).toBe('guest');
  });
});

describe('a gender being saved', () => {
  it.each([
    ['is kept while the person is signed in', 'stays', '{"uid":"a","gender":"female"}'],
    ['is not kept after a sign-out', 'leaves', undefined],
    ['is not kept once somebody else has signed in', 'b', undefined],
  ])('%s', async (_name, then, expected) => {
    const answer = later<unknown>();
    // The sign-in itself is not answered here.
    api.request.mockImplementation((p: string) =>
      p === '/user/me' ? answer.promise : new Promise(() => undefined)
    );
    const t = setup();
    jest.spyOn(authModule, 'authStore').mockReturnValue(t.store);
    t.signIn('a');
    const saving = saveGender('a', 'female');
    if (then === 'leaves') await t.store.signOut();
    if (then === 'b') t.signIn('b');
    answer.resolve({});
    await saving;
    expect(prefStore.getString(PREF_KEYS.profile)).toBe(expected);
  });
});
