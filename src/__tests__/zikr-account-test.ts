import { createZikrAccount } from '@/features/zikr/account';
import { listOp, readGoal, readStreak, readTypes } from '@/features/zikr/api/account';
import type { ZikrGoal } from '@/features/zikr/logic/goal';
import { createZikrStore } from '@/features/zikr/store';
import { forgetAccountPrefs, PREF_KEYS, type PrefStore } from '@/lib/prefs';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';

import { openMigrated, runner } from '../../jest/sqlite';

// P5-02: the account's zikr list, goal and streak, so the app and the website show the same.

const LIB = 'Ya Hayyu Ya Qayyum'; // a library zikr (not built in)
const LIB2 = 'Sayyidul-Istighfar';
const BUILT_IN = 'Durud Ibrahim'; // built in, removable (hidden on the phone, as on the web)
const DEFAULT: ZikrGoal = { dailyTarget: 100, graceDays: 1 };

function memoryPrefs(
  initial: Record<string, string> = {}
): PrefStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getString: (k) => data.get(k),
    setString: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

async function setup(prefs = memoryPrefs()) {
  const sqlite = await openMigrated(':memory:');
  const db = runner(sqlite);
  const store = createZikrStore({ open: async () => db, now: () => Date.now(), prefs });
  await store.start();
  const sent: { method?: string; path: string; body: unknown }[] = [];
  let n = 0;
  const state = { uid: 'u1' as string | null, online: true, verified: true };
  const confirmed = () => (state.verified ? state.uid : null);
  const outbox = createOutbox({
    repo: createOutboxRepo(db),
    request: (path, opts) => {
      if (!state.online) return Promise.reject(new TypeError('Network request failed'));
      sent.push({ method: opts.method, path, body: opts.body });
      return Promise.resolve({ ok: true });
    },
    owner: confirmed,
    newId: () => `op-${String(++n).padStart(8, '0')}`,
    now: () => Date.now(),
  });
  const server = {
    types: [] as string[],
    goal: DEFAULT,
    streak: { current: 7, state: 'active' as const },
  };
  const account = createZikrAccount({
    store,
    outbox: async () => outbox,
    account: confirmed,
    queueAccount: () => state.uid,
    clock: () => ({ now: Date.now(), today: '2026-12-13', timezoneOffset: 360 }),
    prefs,
    fetchTypes: async () =>
      state.online ? [...server.types] : Promise.reject(new Error('offline')),
    fetchGoal: async () => (state.online ? server.goal : Promise.reject(new Error('offline'))),
    fetchStreak: async () => (state.online ? server.streak : Promise.reject(new Error('offline'))),
  });
  store.onAccountEdit((e) => void account.send(e));
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return { store, outbox, account, server, state, sent, prefs, settle };
}

describe('reading the server', () => {
  it('reads streak, goal and types leniently', () => {
    expect(readStreak({ streak: { currentStreak: 12, state: 'paused' } })).toEqual({
      current: 12,
      state: 'paused',
    });
    expect(readStreak({ streak: { currentStreak: '12' } })).toBeNull();
    expect(readGoal({ goal: { dailyTarget: 300, graceDays: 2 } })).toEqual({
      dailyTarget: 300,
      graceDays: 2,
    });
    expect(readGoal({ goal: { dailyTarget: 0 } })).toBeNull();
    expect(readTypes({ types: [{ name: LIB }, { name: '' }, {}] })).toEqual([LIB]);
    expect(readTypes({})).toBeNull();
  });

  it('a removal is a DELETE with an empty JSON body, keyed by the name', () => {
    expect(listOp('u1', LIB, false)).toMatchObject({
      method: 'DELETE',
      path: `/zikr/types/${encodeURIComponent(LIB)}`,
      body: {},
      key: `type:${LIB.toLowerCase()}`,
    });
  });
});

describe('zikr store and account', () => {
  it("started offline: a new goal and list are kept, and the server's older copy does not undo them", async () => {
    const t = await setup();
    t.store.setOwner('u1');
    await t.account.refresh();
    Object.assign(t.state, { online: false, verified: false });
    t.store.setGoal({ dailyTarget: 300, graceDays: 2 });
    t.store.addToList(LIB);
    await t.settle();
    expect(t.sent).toEqual([]);
    // Online again and confirmed: what the server still holds is read before the changes are sent.
    Object.assign(t.state, { online: true, verified: true });
    await t.account.refresh();
    expect(t.store.get().goal).toEqual({ dailyTarget: 300, graceDays: 2 });
    expect(t.store.get().list).toContain(LIB);
    await t.outbox.flush();
    expect(t.sent).toHaveLength(2);
  });

  it("signed in, the account's list, goal and streak are shown; a guest keeps the phone's", async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrAdded]: JSON.stringify([LIB2]) }));
    expect(t.store.get().list).toContain(LIB2); // guest: the phone's list
    t.store.setOwner('u1');
    expect(t.store.get().list).not.toContain(LIB2); // the account starts empty until read
    t.server.types = [LIB];
    t.server.goal = { dailyTarget: 300, graceDays: 2 };
    t.prefs.setString(PREF_KEYS.zikrListMoved, '1'); // no move in this case
    await t.account.refresh();
    await t.account.refreshStreak();
    expect(t.store.get().list).toContain(LIB);
    expect(t.store.get().goal).toEqual({ dailyTarget: 300, graceDays: 2 });
    expect(t.store.get().streak).toBe(7);
    t.store.setOwner(null);
    expect(t.store.get().list).toContain(LIB2);
    expect(t.store.get().list).not.toContain(LIB);
  });

  it('adding and removing a library zikr is sent; a built-in removal stays on the phone', async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrListMoved]: '1' }));
    t.store.setOwner('u1');
    t.store.addToList(LIB);
    await t.settle();
    expect(t.sent).toEqual([{ method: 'POST', path: '/zikr/types', body: { name: LIB } }]);
    t.store.removeFromList(BUILT_IN);
    await t.settle();
    expect(t.sent).toHaveLength(1);
    expect(JSON.parse(t.prefs.getString(PREF_KEYS.zikrHidden)!)).toEqual([BUILT_IN]);
    expect(t.prefs.getString(PREF_KEYS.zikrAdded)).toBeUndefined(); // the account's list is not the phone's
  });

  it('offline: an add then a remove of the same zikr sends only the remove', async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrListMoved]: '1' }));
    t.store.setOwner('u1');
    t.state.online = false;
    t.store.addToList(LIB);
    await t.settle(); // the first send attempt failed; the add waits
    t.store.removeFromList(LIB);
    await t.settle();
    expect(t.outbox.unsentOps('u1', 'zikr.list')).toHaveLength(1);
    expect(t.outbox.unsentOps('u1', 'zikr.list')[0]!.method).toBe('DELETE');
  });

  it("while a change waits, the phone's copy of that part stays; the other part is read", async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrListMoved]: '1' }));
    t.store.setOwner('u1');
    t.state.online = false;
    t.store.addToList(LIB);
    await t.settle();
    t.state.online = true;
    t.server.types = []; // the server has not seen the add yet
    t.server.goal = { dailyTarget: 33, graceDays: 0 };
    // Reads succeed, the send is still waiting (its backoff has not ended).
    await t.account.refresh();
    expect(t.store.get().list).toContain(LIB);
    expect(t.store.get().goal).toEqual({ dailyTarget: 33, graceDays: 0 });
  });

  it('the goal is sent; two changes offline send only the last', async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrListMoved]: '1' }));
    t.store.setOwner('u1');
    t.state.online = false;
    t.store.setGoal({ dailyTarget: 200, graceDays: 1 });
    await t.settle();
    t.store.setGoal({ dailyTarget: 500, graceDays: 2 });
    await t.settle();
    const ops = t.outbox.unsentOps('u1', 'zikr.goal');
    expect(ops).toHaveLength(1);
    expect(JSON.parse(ops[0]!.body)).toEqual({ dailyTarget: 500, graceDays: 2 });
    expect(t.prefs.getString(PREF_KEYS.zikrGoal)).toBeUndefined();
  });

  it('a read for another account than the one signed in now is not applied', async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrListMoved]: '1' }));
    t.store.setOwner('u1');
    t.server.types = [LIB];
    const read = t.account.refresh();
    t.state.uid = 'u2';
    t.store.setOwner('u2');
    await read;
    expect(t.store.get().list).not.toContain(LIB);
  });

  it('a failed streak read keeps the last streak', async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrListMoved]: '1' }));
    t.store.setOwner('u1');
    await t.account.refreshStreak();
    t.state.online = false;
    await t.account.refreshStreak();
    expect(t.store.get().streak).toBe(7);
  });
});

describe('the one-time move of the phone list and goal (kept on the phone before P5-02)', () => {
  it('adds what the account lacks and the goal when the account still has the default', async () => {
    const t = await setup(
      memoryPrefs({
        [PREF_KEYS.zikrAdded]: JSON.stringify([LIB, LIB2, 'Not a zikr']),
        [PREF_KEYS.zikrGoal]: JSON.stringify({ dailyTarget: 300, graceDays: 2 }),
      })
    );
    t.store.setOwner('u1');
    t.server.types = [LIB2];
    await t.account.refresh();
    await t.settle();
    expect(t.sent).toEqual([
      { method: 'POST', path: '/zikr/types', body: { name: LIB } },
      { method: 'POST', path: '/analytics/goal', body: { dailyTarget: 300, graceDays: 2 } },
    ]);
    expect(t.store.get().list).toEqual(expect.arrayContaining([LIB, LIB2]));
    expect(t.store.get().goal).toEqual({ dailyTarget: 300, graceDays: 2 });
    expect(t.prefs.getString(PREF_KEYS.zikrListMoved)).toBe('1');

    // Never again, for this account or the next one.
    t.server.types = [LIB, LIB2];
    await t.account.refresh();
    t.state.uid = 'u2';
    t.store.setOwner('u2');
    t.server.types = [];
    await t.account.refresh();
    await t.settle();
    expect(t.sent).toHaveLength(2);
  });

  it("never overwrites the account's own goal", async () => {
    const t = await setup(
      memoryPrefs({ [PREF_KEYS.zikrGoal]: JSON.stringify({ dailyTarget: 300, graceDays: 2 }) })
    );
    t.store.setOwner('u1');
    t.server.goal = { dailyTarget: 50, graceDays: 0 };
    await t.account.refresh();
    await t.settle();
    expect(t.sent).toEqual([]);
    expect(t.store.get().goal).toEqual({ dailyTarget: 50, graceDays: 0 });
  });

  it('offline at sign-in: nothing moves yet, and the move is not marked done', async () => {
    const t = await setup(memoryPrefs({ [PREF_KEYS.zikrAdded]: JSON.stringify([LIB]) }));
    t.store.setOwner('u1');
    t.state.online = false;
    await t.account.refresh();
    expect(t.prefs.getString(PREF_KEYS.zikrListMoved)).toBeUndefined();
  });
});

describe('leaving the account on this phone', () => {
  it("forgets that account's cached zikr data, not another's", () => {
    const prefs = memoryPrefs({
      [PREF_KEYS.zikrAccount]: JSON.stringify({ uid: 'u1', added: [LIB], goal: DEFAULT }),
    });
    forgetAccountPrefs('u2', prefs);
    expect(prefs.getString(PREF_KEYS.zikrAccount)).toBeDefined();
    forgetAccountPrefs('u1', prefs);
    expect(prefs.getString(PREF_KEYS.zikrAccount)).toBeUndefined();
  });
});
