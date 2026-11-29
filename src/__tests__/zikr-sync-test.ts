import { createZikrRepo, LOCAL_OWNER, type SqlRunner } from '@/features/zikr/data/repo';
import { BATCH_PATH, createZikrSyncRepo, noonTs, type SyncClock } from '@/features/zikr/data/sync';
import { readPerType } from '@/features/zikr/api/summary';
import { createZikrStore } from '@/features/zikr/store';
import { createZikrSyncer } from '@/features/zikr/syncer';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';
import { ApiError, httpError } from '@/lib/api/errors';

import { openMigrated, runner } from '../../jest/sqlite';

const TODAY = '2026-11-29';
const clock: SyncClock = { now: noonTs(TODAY) + 3_600_000, today: TODAY, timezoneOffset: 360 };
const at = (offset: number) => clock.now - offset;

interface Body {
  today: string;
  timezoneOffset: number;
  increments: {
    zikrType: string;
    amount: number;
    ts: number;
    realTs: number;
    startTs?: number;
    untimedAmount: number;
  }[];
}

async function setup() {
  const db: SqlRunner = runner(await openMigrated());
  let n = 0;
  const newId = () => `op-${String(++n).padStart(8, '0')}`;
  const sync = createZikrSyncRepo(db, newId);
  const outbox = createOutboxRepo(db);
  const bodies = (owner = 'u1') => outbox.list(owner).map((o) => JSON.parse(o.body) as Body);
  return {
    db,
    sync,
    outbox,
    bodies,
    newId,
    user: createZikrRepo(db, 'u1'),
    guest: createZikrRepo(db),
  };
}

describe('zikr batches', () => {
  it('turns taps into one batch per day, in the website format', async () => {
    const t = await setup();
    t.user.increment('2026-11-28', 'SubhanAllah', at(80_000_000));
    t.user.increment(TODAY, 'SubhanAllah', at(5000));
    t.user.increment(TODAY, 'SubhanAllah', at(1000));
    t.user.increment(TODAY, 'Alhamdulillah', at(500));
    expect(t.sync.stage('u1', clock)).toBe(2);
    expect(t.outbox.list('u1').map((o) => [o.path, o.trackingDay])).toEqual([
      [BATCH_PATH, '2026-11-28'],
      [BATCH_PATH, TODAY],
    ]);
    const today = t.bodies()[1]!;
    expect(today).toMatchObject({ today: TODAY, timezoneOffset: 360 });
    expect(today.increments.find((i) => i.zikrType === 'SubhanAllah')).toEqual({
      zikrType: 'SubhanAllah',
      amount: 2,
      ts: noonTs(TODAY),
      realTs: at(1000),
      startTs: at(5000),
      untimedAmount: 0,
    });
    expect(t.user.unsent()).toEqual([]);
    expect(t.sync.stage('u1', clock)).toBe(0);
  });

  it('sends nothing for a tap that was undone, and a negative amount for an undone sent tap', async () => {
    const t = await setup();
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.user.undo(TODAY, 'SubhanAllah', at(5));
    expect(t.sync.stage('u1', clock)).toBe(0);
    t.user.increment(TODAY, 'SubhanAllah', at(4));
    t.sync.stage('u1', clock);
    t.user.undo(TODAY, 'SubhanAllah', at(3));
    t.sync.stage('u1', clock);
    expect(t.bodies().map((b) => b.increments[0]!.amount)).toEqual([1, -1]);
    expect(t.bodies()[1]!.increments[0]).not.toHaveProperty('startTs');
  });

  it('splits what is over the server limits and never loses a count', async () => {
    const t = await setup();
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.db.run(`UPDATE zikr_unsent SET amount = 25000`);
    for (let i = 0; i < 120; i++) t.user.increment(TODAY, `type ${i}`, at(10));
    expect(t.sync.stage('u1', clock)).toBe(2);
    const all = t.bodies().flatMap((b) => b.increments);
    expect(Math.max(...t.bodies().map((b) => b.increments.length))).toBe(100);
    expect(Math.max(...all.map((i) => i.amount))).toBe(10_000);
    expect(all.reduce((s, i) => s + i.amount, 0)).toBe(25_120);
  });

  it('keeps the counts unsent when queueing fails halfway', async () => {
    const t = await setup();
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.user.increment('2026-11-28', 'SubhanAllah', at(10));
    const broken = createZikrSyncRepo(t.db, () => 'same-id-00');
    expect(() => broken.stage('u1', clock)).toThrow();
    expect(t.outbox.list('u1')).toEqual([]);
    expect(t.user.unsent()).toHaveLength(2);
  });

  it('moves a batch dated in the future to today once the date is right, under the same id', async () => {
    const t = await setup();
    t.user.increment('2027-03-01', 'SubhanAllah', at(10));
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.sync.stage('u1', clock);
    const before = t.outbox.list('u1');
    t.sync.redateFuture('u1', clock);
    const after = t.outbox.list('u1');
    expect(after.map((o) => o.id)).toEqual(before.map((o) => o.id));
    expect(after.map((o) => o.trackingDay)).toEqual([TODAY, TODAY]);
    for (const b of t.bodies()) expect(b).toMatchObject({ today: TODAY });
    expect(t.bodies().every((b) => b.increments[0]!.realTs <= clock.now)).toBe(true);
  });
});

describe('server counts', () => {
  it('replace the phone counts, with unsent taps on top', async () => {
    const t = await setup();
    for (let i = 0; i < 3; i++) t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.sync.applyServerDay('u1', TODAY, { SubhanAllah: 10, Alhamdulillah: 4 }, clock.now);
    const rows = Object.fromEntries(t.user.day(TODAY).map((r) => [r.zikrType, r]));
    expect(rows.SubhanAllah).toMatchObject({ count: 13, shown: 13 });
    expect(rows.Alhamdulillah).toMatchObject({ count: 4, shown: 4 });
  });

  it('do not undo a reset of the counter on screen', async () => {
    const t = await setup();
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.user.reset(TODAY, 'SubhanAllah', at(5));
    t.sync.stage('u1', clock);
    t.sync.applyServerDay('u1', TODAY, { SubhanAllah: 8 }, clock.now);
    expect(t.user.day(TODAY)[0]).toMatchObject({ count: 8, shown: 0 });
  });

  it('are read leniently', () => {
    expect(readPerType({ a: 1, b: 'x', c: null, d: NaN })).toEqual({ a: 1 });
    expect(readPerType([1])).toBeNull();
    expect(readPerType(undefined)).toBeNull();
  });
});

describe('guest counts', () => {
  it('never leave the phone without a yes', async () => {
    const t = await setup();
    t.guest.increment(TODAY, 'SubhanAllah', at(10));
    t.sync.stage('u1', clock);
    expect(t.outbox.list('u1')).toEqual([]);
    expect(t.sync.guestOffer(TODAY).total).toBe(1);
    expect(t.guest.unsent()).toHaveLength(1);
  });

  it('move to the account once, and leave older days on the phone', async () => {
    const t = await setup();
    t.user.increment(TODAY, 'SubhanAllah', at(20));
    t.guest.increment(TODAY, 'SubhanAllah', at(10));
    t.guest.increment('2026-11-27', 'SubhanAllah', at(170_000_000));
    t.guest.increment('2026-11-20', 'SubhanAllah', at(800_000_000));
    expect(t.sync.guestOffer(TODAY).total).toBe(2);
    t.sync.adoptGuest('u1', clock);
    t.sync.adoptGuest('u1', clock);
    expect(t.bodies().flatMap((b) => b.increments)).toHaveLength(2);
    expect(t.user.day(TODAY)[0]).toMatchObject({ count: 2 });
    expect(t.guest.day(TODAY)).toEqual([]);
    expect(t.guest.day('2026-11-20')).toHaveLength(1);
    expect(t.sync.guestOffer(TODAY)).toEqual({ total: 0, signature: '' });
  });

  it('ask again only when the counts changed', async () => {
    const t = await setup();
    t.guest.increment(TODAY, 'SubhanAllah', at(10));
    const first = t.sync.guestOffer(TODAY).signature;
    expect(t.sync.guestOffer(TODAY).signature).toBe(first);
    t.guest.increment(TODAY, 'SubhanAllah', at(9));
    expect(t.sync.guestOffer(TODAY).signature).not.toBe(first);
    expect(LOCAL_OWNER).toBe('guest');
  });
});

describe('a whole sync', () => {
  async function wired() {
    const t = await setup();
    const server = { counts: {} as Record<string, number>, seen: new Set<string>() };
    const s = {
      uid: 'u1' as string | null,
      fail: null as unknown,
      loseAnswer: false,
      now: clock.now,
    };
    const reads: number[] = [];
    const outbox = createOutbox({
      repo: t.outbox,
      owner: () => s.uid,
      newId: t.newId,
      now: () => s.now,
      request: async (_path, opts) => {
        if (s.fail) throw s.fail;
        // The server's own dedupe (idempotency.ts).
        if (!server.seen.has(opts.opId!)) {
          server.seen.add(opts.opId!);
          for (const i of (opts.body as Body).increments) {
            server.counts[i.zikrType] = (server.counts[i.zikrType] ?? 0) + i.amount;
          }
        }
        if (s.loseAnswer) throw new ApiError({ kind: 'timeout' });
      },
    });
    const syncer = createZikrSyncer({
      repo: () => t.sync,
      account: () => s.uid,
      clock: () => clock,
      flush: () => outbox.flush(),
      fetchToday: async () => {
        reads.push(1);
        return { ...server.counts };
      },
      onChanged: () => undefined,
    });
    return { ...t, server, s, reads, syncer };
  }

  it('counts once even when the answer was lost', async () => {
    const t = await wired();
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.s.loseAnswer = true;
    await t.syncer.sync();
    expect(t.reads).toHaveLength(0);
    expect(t.user.day(TODAY)[0]!.count).toBe(1);
    t.s.loseAnswer = false;
    t.s.now += 60_000;
    await t.syncer.sync();
    expect(t.server.counts).toEqual({ SubhanAllah: 1 });
    expect(t.user.day(TODAY)[0]!.count).toBe(1);
    expect(t.sync.queued('u1')).toBe(0);
  });

  it('keeps everything offline and shows the phone counts', async () => {
    const t = await wired();
    t.s.fail = new ApiError({ kind: 'network' });
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    await t.syncer.sync();
    expect(t.sync.queued('u1')).toBe(1);
    expect(t.user.day(TODAY)[0]!.count).toBe(1);
  });

  it('keeps a refused batch on the phone, and says so', async () => {
    const t = await wired();
    t.s.fail = httpError(400, {}, null);
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    await t.syncer.sync();
    expect(t.sync.refused('u1')).toBe(1);
    t.s.fail = null;
    await t.syncer.sync();
    expect(t.user.day(TODAY)[0]!.count).toBe(1);
  });

  it('sends nothing without an account', async () => {
    const t = await wired();
    t.s.uid = null;
    t.user.increment(TODAY, 'SubhanAllah', at(10));
    t.guest.increment(TODAY, 'SubhanAllah', at(10));
    await t.syncer.sync();
    expect(t.server.counts).toEqual({});
    expect(t.user.unsent()).toHaveLength(1);
  });
});

describe('whose counts', () => {
  it('switch with the account, and taps before Firebase answers belong to the last account', async () => {
    const db = runner(await openMigrated());
    const data = new Map<string, string>();
    const prefs = {
      getString: (k: string) => data.get(k),
      setString: (k: string, v: string) => void data.set(k, v),
      remove: (k: string) => void data.delete(k),
    };
    const make = () => createZikrStore({ open: async () => db, now: () => clock.now, prefs });
    const first = make();
    await first.start();
    first.increment();
    first.setOwner('u1');
    expect(first.get().todayTotal).toBe(0);
    first.increment();
    first.increment();

    const restarted = make();
    await restarted.start();
    expect(restarted.get().todayTotal).toBe(2);
    restarted.increment();
    restarted.setOwner('u1');
    expect(restarted.get().todayTotal).toBe(3);
    restarted.setOwner('u2');
    expect(restarted.get().todayTotal).toBe(0);
    restarted.setOwner(null);
    expect(restarted.get().todayTotal).toBe(1);
  });
});
