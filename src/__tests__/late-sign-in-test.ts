import { removeAccount } from '@/features/auth/api/deleteAccount';
import { saveGender } from '@/features/auth/api/gender';
import { verifyAccount } from '@/features/auth/api/verify';
import type { AuthUser } from '@/features/auth/logic/backend';
import * as authModule from '@/features/auth/store';
import { createAuthStore, type AuthDeps } from '@/features/auth/store';
import { subscribeDayStart } from '@/features/settings/dayStart';
import { createApiClient } from '@/lib/api/client';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { wipeAccount } from '@/sync/wipeAccount';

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
jest.mock('@/db/runner', () => ({
  openSqlRunner: async () => ({
    all: () => [],
    run: jest.fn(),
    transaction: (f: () => void) => f(),
  }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn(), alone: jest.fn() } }));
const { api } = jest.requireMock('@/lib/api') as {
  api: { request: jest.Mock; alone: jest.Mock };
};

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

function setup(remove?: AuthDeps['remove']) {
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
    ...(remove ? { remove } : {}),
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

  describe('while its account is being deleted', () => {
    const ok = (body: unknown) =>
      ({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () => JSON.stringify(body),
      }) as Response;

    /** The app's own deletion on the real client; Firebase's sign-out ends when the test says so. */
    function deleting(verified: Promise<Response>, removed = ok({})) {
      const client = createApiClient({
        baseUrl: () => 'http://localhost/api',
        client: () => 'test',
        session: async () => ({ uid: 'a', token: 't' }),
        fetch: async (url: string) => (url.endsWith('/auth/verify') ? verified : removed),
      } as unknown as Parameters<typeof createApiClient>[0]);
      api.request.mockImplementation(client.request);
      api.alone.mockImplementation(client.alone);
      const signedOut = later<void>();
      const t = setup((backend, ...rest) =>
        removeAccount(
          { ...backend, signOut: () => signedOut.promise.then(backend.signOut) },
          ...rest
        )
      );
      return { ...t, endSignOut: () => signedOut.resolve() };
    }

    it('leaves nothing of it when the answer comes meanwhile', async () => {
      const answer = later<Response>();
      const t = deleting(answer.promise);
      t.signIn('a');
      await flush();
      const gone = t.store.deleteAccount({ password: 'pw' });
      answer.resolve(ok({ user: A }));
      t.endSignOut();
      expect(await gone).toBeNull();
      expect(kept()).toEqual(NOTHING);
      expect(t.store.get().status).toBe('guest');
    });

    it('a deletion the server refuses changes nothing, and the answer is still kept', async () => {
      const answer = later<Response>();
      const refused = {
        ok: false,
        status: 409,
        headers: new Headers(),
        text: async () => '{"error":"staff_account"}',
      } as Response;
      const t = deleting(answer.promise, refused);
      t.signIn('a');
      await flush();
      prefStore.setString(PREF_KEYS.hijriOffset, '-2');
      const gone = t.store.deleteAccount({ password: 'pw' });
      await flush();
      expect(prefStore.getString(PREF_KEYS.hijriOffset)).toBe('-2');
      answer.resolve(ok({ user: A }));
      expect(await gone).toBe('settings.toast.deleteBlockedStaff');
      await flush();
      expect(kept()).toEqual(A_KEPT);
      expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: true });
    });

    it('nor when the outbox opens after the phone was cleaned, before the sign-out ends', async () => {
      const opening = later<unknown>();
      mockOutbox = opening.promise;
      const t = deleting(Promise.resolve(ok({ user: A })));
      t.signIn('a');
      await flush();
      const gone = t.store.deleteAccount({ password: 'pw' });
      await flush();
      opening.resolve(idle);
      await flush();
      expect(t.store.get().status).toBe('signed_in');
      expect(kept()).toEqual(NOTHING);
      t.endSignOut();
      expect(await gone).toBeNull();
    });
  });

  it("deleting removes the Hijri answers too and redraws; a sign-out keeps the person's settings", async () => {
    api.request.mockResolvedValue({ user: A });
    const t = setup();
    t.signIn('a');
    await flush();
    prefStore.setString(PREF_KEYS.hijriAnswers, '[]');
    await t.store.signOut();
    expect(kept().slice(1)).toEqual(A_KEPT.slice(1));
    expect(prefStore.getString(PREF_KEYS.hijriAnswers)).toBe('[]');
    const redrawn = jest.fn();
    const stop = subscribeDayStart(redrawn);
    await wipeAccount('a');
    stop();
    expect(kept()).toEqual(NOTHING);
    expect(prefStore.getString(PREF_KEYS.hijriAnswers)).toBeUndefined();
    expect(redrawn).toHaveBeenCalledTimes(1);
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
