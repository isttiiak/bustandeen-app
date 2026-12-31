import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ClosedAccountGate } from '@/features/auth/components/ClosedAccountGate';
import type { AuthUser } from '@/features/auth/logic/backend';
import { createAuthStore, type AuthDeps } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { createApiClient } from '@/lib/api/client';
import { ApiError, httpError, type ClosedAccount } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import {
  closedNote,
  closedNotes,
  forgetClosedNote,
  noteBack,
  noteClosed,
} from '@/sync/closedAccounts';
import type { SqlRunner } from '@/sync/outbox/repo';
import { forgetExpiredWrites, wipeDeletedAccounts } from '@/sync/wipeAccount';

import { openMigrated, runner } from '../../jest/sqlite';

// An account that waits 30 days to be deleted (website v5.246.0): the app shows the day and the way back, only the
// person's own tap brings it back, and what is left on the phone goes once the account is gone.

let mockDb: SqlRunner;
jest.mock('@/db/runner', () => ({ openSqlRunner: async () => mockDb }));
const mockUpdate = { needed: false };
jest.mock('@/features/update/store', () => ({ useUpdateView: () => mockUpdate }));

const DAY = 24 * 3_600_000;
const DELETE_AFTER = '2027-01-27T10:00:00.000Z';
const mine: ClosedAccount = { deleteAfter: DELETE_AFTER, canReopen: true };
const ayesha: AuthUser = { uid: 'u1', email: 'a@example.com', emailVerified: true };
const refusal = (c: ClosedAccount = mine) =>
  httpError(403, { ok: false, error: 'account_closed', ...c }, null);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));

function setup(over: Partial<AuthDeps> = {}) {
  const server = { closed: mine as ClosedAccount | null, offline: false };
  let push: (u: AuthUser | null) => void = () => undefined;
  const signOut = jest.fn(async () => push(null));
  const verify = jest.fn(async (): Promise<unknown> => {
    if (server.offline) throw new ApiError({ kind: 'network' });
    if (server.closed) throw refusal(server.closed);
    return {};
  });
  const reopen = jest.fn(async (): Promise<unknown> => {
    if (server.offline) throw new ApiError({ kind: 'network' });
    server.closed = null;
    return {};
  });
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        push = cb;
        return () => undefined;
      },
      signIn: async () => undefined,
      signOut,
      reauthenticate: async () => undefined,
      refresh: async () => null,
      session: async () => null,
    },
    verify,
    reopen,
    notes: { get: closedNote, closed: noteClosed, back: (uid) => noteBack(uid) },
    ...over,
  });
  store.start();
  return { store, server, signOut, verify, reopen, push: (u: AuthUser | null) => push(u) };
}

beforeEach(async () => {
  mockDb = runner(await openMigrated());
  prefStore.remove(PREF_KEYS.closedAccounts);
  mockUpdate.needed = false;
  setLang('en');
});

describe('the sign-in check', () => {
  it('keeps the person signed in as closed, and asking again never brings the account back', async () => {
    const t = setup();
    t.push(ayesha);
    await settle();
    expect(t.store.get()).toMatchObject({ status: 'closed', closed: mine, verified: false });
    await t.store.retryVerify();
    expect(t.store.get().status).toBe('closed');
    expect(t.signOut).not.toHaveBeenCalled();
    expect(t.reopen).not.toHaveBeenCalled();
  });

  it('stays closed after a restart without a connection', async () => {
    noteClosed('u1', mine);
    const t = setup();
    t.server.offline = true;
    t.push(ayesha);
    expect(t.store.get()).toMatchObject({ status: 'closed', closed: mine });
    await settle();
    expect(t.store.get().status).toBe('closed');
  });

  it('opens when it was brought back on another device', async () => {
    noteClosed('u1', mine);
    const t = setup();
    t.server.closed = null;
    t.push(ayesha);
    await settle();
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: true });
    expect(t.store.get().closed).toBeUndefined();
    expect(closedNote('u1')).toBeNull();
    expect(closedNotes().u1).toHaveProperty('backAt');
  });

  it('hears of it from any refused call while the app is open', async () => {
    const t = setup();
    t.server.closed = null;
    t.push(ayesha);
    await settle();
    expect(t.store.get().verified).toBe(true);

    t.server.closed = mine;
    const client = createApiClient({
      baseUrl: () => 'https://api.test/api',
      session: async () => ({ uid: 'u1', token: 't' }),
      client: () => 'test',
      fetch: (async () => ({
        ok: false,
        status: 403,
        headers: { get: () => null },
        text: async () => '{"ok":false,"error":"account_closed"}',
      })) as unknown as typeof fetch,
      onAccountClosed: t.store.accountClosed,
    });
    await expect(client.request('/zikr/summary')).rejects.toMatchObject({ status: 403 });
    await settle();
    expect(t.store.get()).toMatchObject({ status: 'closed', closed: mine });
  });

  it('a check from before the return does not close the account again', async () => {
    let answer: (e: unknown) => void = () => undefined;
    const t = setup();
    t.push(ayesha);
    await settle();
    t.verify.mockImplementationOnce(() => new Promise((_, reject) => (answer = reject)));
    const old = t.store.retryVerify();
    expect(await t.store.reopenAccount()).toBeNull();
    answer(refusal());
    await old;
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: true });
  });

  it('shows the closed screen when closing worked but the sign-out did not', async () => {
    const t = setup({ close: async () => ({ closed: mine }) });
    t.server.closed = null;
    t.push(ayesha);
    await settle();
    await t.store.closeAccount({ password: 'pw' });
    expect(t.store.get().status).toBe('closed');
  });
});

describe('the closed screen', () => {
  async function open(closed: ClosedAccount = mine) {
    const t = setup();
    t.server.closed = closed;
    await render(<ClosedAccountGate store={t.store} />);
    await act(async () => t.push(ayesha));
    await settle();
    return t;
  }

  it('names the day and brings the account back on the button only', async () => {
    const t = await open();
    expect(screen.getByText(/deleted on 27 January 2027/)).toBeOnTheScreen();
    expect(t.reopen).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('closed-account-reopen'));
    await settle();
    expect(t.reopen).toHaveBeenCalledTimes(1);
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: true });
    expect(screen.queryByTestId('closed-account')).toBeNull();
  });

  it('says so when there is no connection, and stays', async () => {
    const t = await open();
    t.server.offline = true;
    await fireEvent.press(screen.getByTestId('closed-account-reopen'));
    await settle();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(t.store.get().status).toBe('closed');
  });

  it('closed by our team: no way back here, only the address and signing out', async () => {
    const t = await open({ ...mine, canReopen: false });
    expect(screen.queryByTestId('closed-account-reopen')).toBeNull();
    expect(screen.getByText(/ansar@bustandeen\.com/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('closed-account-sign-out'));
    await settle();
    expect(t.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('closed-account')).toBeNull();
    expect(closedNote('u1')).not.toBeNull();
  });

  it('speaks Bangla', async () => {
    setLang('bn');
    await open();
    expect(screen.getByText('আপনার অ্যাকাউন্ট বন্ধ আছে')).toBeOnTheScreen();
    expect(screen.getByText('আমার অ্যাকাউন্ট ফিরিয়ে আনুন')).toBeOnTheScreen();
    expect(screen.getByText(/২৭ জানুয়ারি,? ২০২৭/)).toBeOnTheScreen();
  });

  it('leaves the screen to an update that is needed', async () => {
    mockUpdate.needed = true;
    await open();
    expect(screen.queryByTestId('closed-account')).toBeNull();
  });
});

describe('after the day', () => {
  const at = Date.parse(DELETE_AFTER);
  const queue = (uid: string) =>
    mockDb.run(
      `INSERT INTO outbox (id, owner_uid, domain, method, path, body, created_at, state)
       VALUES (?, ?, 'salat', 'POST', '/x', '{}', 1, 'pending')`,
      [`op-${uid}`, uid]
    );
  const owners = () =>
    mockDb.all<{ o: string }>('SELECT owner_uid AS o FROM outbox ORDER BY o').map((r) => r.o);

  it('keeps unsent writes until then, and removes only that account’s afterwards', async () => {
    ['u1', 'u2', 'u3'].forEach(queue);
    noteClosed('u1', mine);
    noteClosed('u3', mine);
    prefStore.setString(PREF_KEYS.discreetMode, '1');
    await wipeDeletedAccounts(null, at + DAY);
    expect(owners()).toEqual(['u1', 'u2', 'u3']);
    await wipeDeletedAccounts('u3', at + 3 * DAY);
    expect(owners()).toEqual(['u2', 'u3']);
    expect(closedNote('u1')).toBeNull();
    // What the person signed in now chose is not touched.
    expect(prefStore.getString(PREF_KEYS.discreetMode)).toBe('1');
    prefStore.remove(PREF_KEYS.discreetMode);
  });

  it('clears what a signed-out account can never send any more, but not its notes and zikr', async () => {
    const add = (id: string, uid: string, path: string, state = 'pending') =>
      mockDb.run(
        `INSERT INTO outbox (id, owner_uid, domain, method, path, body, created_at, state)
         VALUES (?, ?, 'd', 'POST', ?, '{}', ?, ?)`,
        [id, uid, path, at, state]
      );
    const left = () =>
      mockDb.all<{ id: string }>('SELECT id FROM outbox ORDER BY id').map((r) => r.id);
    add('cycle', 'u1', '/cycle/start');
    add('cut-off', 'u1', '/salat', 'sending');
    add('note', 'u1', '/quran/notes');
    add('zikr', 'u1', '/zikr/increment/batch');
    add('mine', 'u2', '/salat');
    const all = ['cut-off', 'cycle', 'mine', 'note', 'zikr'];
    // An account closed for almost its 30 days can still come back and send a write of 28 days.
    await forgetExpiredWrites('u2', at + 28 * DAY);
    expect(left()).toEqual(all);
    await forgetExpiredWrites('u2', at + 28 * DAY + 1);
    expect(left()).toEqual(['mine', 'note', 'zikr']);
    await forgetExpiredWrites(null, at + 28 * DAY + 1);
    expect(left()).toEqual(['note', 'zikr']);
  });

  it('never clears an account that came back', async () => {
    queue('u1');
    noteClosed('u1', mine);
    noteBack('u1', at - DAY);
    await wipeDeletedAccounts(null, at + 60 * DAY);
    expect(owners()).toEqual(['u1']);
    forgetClosedNote('u1');
    expect(closedNotes()).toEqual({});
  });

  it('reads damaged notes as none', () => {
    prefStore.setString(PREF_KEYS.closedAccounts, '{"u1":{"deleteAfter":"soon"},"u2":7');
    expect(closedNotes()).toEqual({});
    prefStore.setString(PREF_KEYS.closedAccounts, '{"u1":{"deleteAfter":"soon","canReopen":true}}');
    expect(closedNote('u1')).toBeNull();
  });
});
