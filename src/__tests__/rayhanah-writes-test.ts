import type { QueryClient } from '@tanstack/react-query';
import type { DatabaseSync } from 'node:sqlite';

import { readExcuse, type HerDays } from '@/features/rayhanah/api/excused';
import { readRecord } from '@/features/rayhanah/api/record';
import { dropsWithRefused } from '@/features/rayhanah/logic/writes';
import { createCycleWrites } from '@/features/rayhanah/store';
import type { RequestOptions } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { createAppQueryClient, ownedKey } from '@/lib/query';
import type { OutboxListener } from '@/sync/appOutbox';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';

import { openMigrated, runner } from '../../jest/sqlite';

// P8-03: her changes through the app's one outbox: kept over an app kill, sent in order, only for her account, and nothing
// of a refused one left on the phone.

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
jest.mock('@/sync/appOutbox', () => ({
  appOutbox: jest.fn(),
  subscribeAppOutbox: jest.fn(),
  queueAccount: jest.fn(),
}));

const offline = () => new ApiError({ kind: 'network' });
const refused = () => httpError(400, { error: 'A cycle is already active' }, null);

const clients: QueryClient[] = [];
const databases: DatabaseSync[] = [];
afterEach(() => {
  clients.splice(0).forEach((c) => c.clear());
  databases.splice(0).forEach((d) => d.close());
});

/** One app run over the given database: a kill keeps only the file. */
async function launch(sqlite: DatabaseSync, shared: { owner: string | null; now: number }) {
  const sent: { path: string; opts: RequestOptions }[] = [];
  const replies: (Error | 'hang' | undefined)[] = [];
  const outboxListeners = new Set<OutboxListener>();
  const ownerListeners = new Set<() => void>();
  let n = 0;
  const outbox = createOutbox({
    repo: createOutboxRepo(runner(sqlite)),
    request: (path, opts) => {
      sent.push({ path, opts });
      const r = replies.shift();
      if (r === 'hang') return new Promise(() => undefined);
      return r ? Promise.reject(r) : Promise.resolve({ ok: true });
    },
    owner: () => shared.owner,
    newId: () => `op-${Math.random().toString(36).slice(2, 10)}-${++n}`,
    now: () => shared.now,
    emptied: dropsWithRefused,
    onSent: (op) => outboxListeners.forEach((l) => l({ type: 'sent', op })),
    onGivenUp: (op, state) => outboxListeners.forEach((l) => l({ type: 'given_up', op, state })),
  });
  outbox.recover();
  const qc = createAppQueryClient();
  clients.push(qc);
  const writes = createCycleWrites({
    outbox: () => Promise.resolve(outbox),
    account: () => shared.owner,
    cacheOwner: () => shared.owner,
    subscribeOwner: (l) => {
      ownerListeners.add(l);
      return () => ownerListeners.delete(l);
    },
    subscribeOutbox: (l) => {
      outboxListeners.add(l);
      return () => outboxListeners.delete(l);
    },
    queryClient: () => qc,
  });
  await writes.start();
  const signIn = (uid: string | null) => {
    shared.owner = uid;
    ownerListeners.forEach((l) => l());
  };
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await outbox.flush();
  };
  return { sent, replies, outbox, qc, writes, signIn, settle };
}

async function setup(owner: string | null = 'her') {
  const sqlite = await openMigrated();
  databases.push(sqlite);
  const shared = { owner, now: Date.UTC(2027, 1, 15, 9) };
  return { sqlite, shared, ...(await launch(sqlite, shared)) };
}
const left = (db: DatabaseSync) =>
  db.prepare('SELECT path, state FROM outbox ORDER BY rowid').all() as { path: string }[];

const emptied = (db: DatabaseSync) =>
  (
    db.prepare('SELECT body, op_key, tracking_day FROM outbox ORDER BY rowid').all() as object[]
  ).map((r) => ({ ...r }));

const START = { date: '2027-02-15', type: 'hayd' as const, startMark: { slot: 'asr' as const } };

describe('her changes', () => {
  it('a guest queues nothing', async () => {
    const t = await setup(null);
    expect(await t.writes.startPeriod(START)).toBe(false);
    expect(left(t.sqlite)).toEqual([]);
  });

  it('offline: shown at once, kept over an app kill, then sent once under the same id', async () => {
    const t = await setup();
    t.replies.push(offline());
    await t.writes.startPeriod(START);
    await t.settle();
    expect(t.writes.get().ops).toMatchObject([{ kind: 'start', body: START }]);

    const again = await launch(t.sqlite, t.shared);
    expect(again.writes.get().ops).toHaveLength(1);
    t.shared.now += 60_000;
    await again.settle();
    expect(again.sent).toHaveLength(1);
    expect(again.sent[0]).toMatchObject({
      path: '/cycle/start',
      opts: { opId: t.sent[0]!.opts.opId, body: START, asUid: 'her' },
    });
    expect(left(t.sqlite)).toEqual([]);
    expect(again.writes.get().ops).toEqual([]);
  });

  it('killed while a save was on its way: it is sent again under the same id', async () => {
    const t = await setup();
    t.replies.push('hang');
    await t.writes.startPeriod(START);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(t.sent).toHaveLength(1);
    const again = await launch(t.sqlite, t.shared);
    await again.settle();
    expect(again.sent[0]!.opts.opId).toBe(t.sent[0]!.opts.opId);
  });

  it('start, end and start again on the same day keep their order', async () => {
    const t = await setup();
    t.replies.push(offline());
    await t.writes.startPeriod(START);
    await t.settle();
    await t.writes.endPeriod({ date: '2027-02-15' });
    await t.writes.startPeriod(START);
    expect(t.writes.get().ops.map((o) => o.kind)).toEqual(['start', 'end', 'start']);
  });

  it('a second tap on the same button queues nothing more', async () => {
    const t = await setup();
    t.replies.push(offline());
    expect(await t.writes.startPeriod(START)).toBe(true);
    expect(await t.writes.startPeriod(START)).toBe(false);
    expect(await t.writes.endPeriod({ date: '2027-02-16' })).toBe(true);
    expect(await t.writes.endPeriod({ date: '2027-02-16' })).toBe(false);
  });

  it('"I don\'t remember" leaves that mark out of what is sent', async () => {
    const t = await setup();
    await t.writes.addPast({
      startDate: '2026-11-22',
      endDate: '2026-11-28',
      type: 'hayd',
      today: '2027-02-15',
      endMark: { slot: 'dhuhr', enough: false },
    });
    await t.settle();
    expect(Object.keys(t.sent[0]!.opts.body as object).sort()).toEqual(
      ['endDate', 'endMark', 'startDate', 'today', 'type'].sort()
    );
  });

  it('refused (another phone was first): gone from the phone at once, and she is told', async () => {
    const t = await setup();
    t.replies.push(refused());
    await t.writes.startPeriod(START);
    await t.settle();
    expect(emptied(t.sqlite)).toEqual([{ body: '{}', op_key: null, tracking_day: null }]);
    expect(t.writes.get()).toMatchObject({ ops: [], dropped: 1 });
    t.writes.dismissDropped();
    expect(t.writes.get().dropped).toBe(0);
    expect(left(t.sqlite)).toEqual([]);
  });

  it.each([
    ['refused', 60_000],
    ['too old', 14 * 86_400_000 + 1],
  ])(
    'a start %s while no screen listens: emptied, its end not sent, and she is told later',
    async (why, later) => {
      const t = await setup();
      t.replies.push(offline());
      await t.writes.startPeriod(START);
      await t.settle();
      // Younger than the start, so it is not too old itself.
      t.shared.now += 1_000;
      await t.writes.endPeriod({ date: '2027-02-20' });
      t.shared.now += later - 1_000;

      const sent: string[] = [];
      const bare = createOutbox({
        repo: createOutboxRepo(runner(t.sqlite)),
        request: (path) => {
          sent.push(path);
          return Promise.reject(refused());
        },
        owner: () => 'her',
        newId: () => 'unused',
        now: () => t.shared.now,
        emptied: dropsWithRefused,
      });
      await bare.flush();
      expect(sent).toEqual(why === 'refused' ? ['/cycle/start'] : []);
      expect(emptied(t.sqlite)).toEqual([{ body: '{}', op_key: null, tracking_day: null }]);

      const again = await launch(t.sqlite, t.shared);
      expect(again.writes.get()).toMatchObject({ ops: [], dropped: 1 });
    }
  );

  it('a second tap on the same past period queues nothing more', async () => {
    const t = await setup();
    t.replies.push(offline());
    const past = {
      startDate: '2027-01-10',
      endDate: '2027-01-15',
      today: '2027-02-15',
      type: 'hayd' as const,
    };
    expect(await t.writes.addPast(past)).toBe(true);
    expect(await t.writes.addPast(past)).toBe(false);
  });

  it('the end of a refused start is not sent: it could end another period', async () => {
    const t = await setup();
    t.replies.push(offline());
    await t.writes.startPeriod(START);
    await t.settle();
    await t.writes.endPeriod({ date: '2027-02-20' });
    t.replies.push(refused());
    t.shared.now += 60_000;
    await t.settle();
    expect(t.sent.map((s) => s.path)).toEqual(['/cycle/start', '/cycle/start']);
    expect(emptied(t.sqlite)).toHaveLength(1);
    expect(t.writes.get().ops).toEqual([]);
  });

  it('a sign-out keeps what waits, and another account neither sees nor sends it', async () => {
    const t = await setup();
    t.replies.push(offline());
    await t.writes.startPeriod(START);
    await t.settle();
    t.signIn(null);
    expect(t.writes.get().ops).toEqual([]);
    t.signIn('someone-else');
    t.shared.now += 60_000;
    await t.settle();
    expect(t.writes.get().ops).toEqual([]);
    expect(t.sent).toHaveLength(1);
    t.signIn('her');
    await t.settle();
    expect(t.sent).toHaveLength(2);
  });

  it('once sent it stays on the screen until the fresh copy comes, no longer waiting', async () => {
    const t = await setup();
    const key = ownedKey('her', 'cycle', 'excuse', '2027-02-15');
    const res = { active: null, logs: [], fastEpisodes: [], madhab: 'hanafi', madhabChosen: true };
    t.qc.setQueryData<HerDays>(key, {
      ...readExcuse(res),
      discreet: false,
      day: '2027-02-15',
      record: readRecord(res),
    });
    await t.writes.startPeriod(START);
    await t.settle();
    const shown = t.qc.getQueryData<HerDays>(key)!;
    expect(shown.record.active).toMatchObject({ startDate: '2027-02-15', waiting: false });
    expect(shown.fastEpisodes).toEqual([{ from: '2027-02-15', to: null }]);
    // Read again, with the prayers the server excuses.
    expect(t.qc.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('a correction waits until everything before it is on the server', async () => {
    const t = await setup();
    t.replies.push(offline(), offline());
    await t.writes.startPeriod(START);
    await t.settle();
    expect(await t.writes.sendFirst()).toBe(false);
    expect(await t.writes.sendFirst()).toBe(true);
    expect(left(t.sqlite)).toEqual([]);
  });
});
