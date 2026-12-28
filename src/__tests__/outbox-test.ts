import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { RequestOptions } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { maxOpAge, noteBack, noteClosed } from '@/sync/closedAccounts';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo, type NewOp, type OutboxOp, type SqlRunner } from '@/sync/outbox/repo';
import {
  KEEP_REFUSED_MS,
  MAX_OP_AGE_MS,
  MAX_OP_AGE_RETURNED_MS,
  backoffMs,
  outcomeOf,
} from '@/sync/outbox/rules';

function openDb(): SqlRunner {
  const db = new DatabaseSync(':memory:');
  const dir = join(__dirname, '../db/migrations');
  for (const f of readdirSync(dir)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  return {
    run: (sql, params = []) => void db.prepare(sql).run(...params),
    all: <T>(sql: string, params: readonly (string | number | null)[] = []) =>
      db.prepare(sql).all(...params) as T[],
    transaction: (fn) => fn(),
  };
}

const write = (over: Partial<NewOp> = {}): NewOp => ({
  ownerUid: 'u1',
  domain: 'zikr',
  method: 'POST',
  path: '/zikr/increment/batch',
  body: { today: '2026-11-29' },
  trackingDay: '2026-11-29',
  ...over,
});

const http = (status: number, body: unknown = {}, retryAfter: string | null = null) =>
  httpError(status, body, retryAfter);

function setup(db: SqlRunner = openDb(), maxAgeMs?: (op: OutboxOp) => number) {
  const state = { now: 1_000_000, owner: 'u1' as string | null };
  const sent: { path: string; opts: RequestOptions }[] = [];
  const replies: (unknown | (() => void))[] = [];
  const events: string[] = [];
  let n = 0;
  const repo = createOutboxRepo(db);
  const outbox = createOutbox({
    repo,
    request: (path, opts) => {
      sent.push({ path, opts });
      const r = replies.shift();
      if (typeof r === 'function') (r as () => void)();
      return r instanceof Error ? Promise.reject(r) : Promise.resolve({ ok: true });
    },
    owner: () => state.owner,
    newId: () => `op-${String(++n).padStart(8, '0')}`,
    now: () => state.now,
    maxAgeMs,
    onSent: (op) => events.push(`sent ${op.id}`),
    onGivenUp: (op, s) => events.push(`${s} ${op.id}`),
    onPaused: (why) => events.push(`paused ${why}`),
  });
  return { state, sent, replies, events, repo, outbox, db };
}

describe('outbox rules', () => {
  it('backs off 30 s, 60 s, 2 min ... 15 min, honouring Retry-After within the cap', () => {
    expect([1, 2, 3, 20].map((a) => backoffMs(a))).toEqual([30_000, 60_000, 120_000, 900_000]);
    expect(backoffMs(1, 45)).toBe(45_000);
    expect(backoffMs(3, 5)).toBe(120_000);
    expect(backoffMs(1, 99_999)).toBe(900_000);
  });
  it('with no connection it tries again sooner: 5 s, 10 s, 20 s ... 15 min', () => {
    expect([1, 2, 3, 20].map((a) => backoffMs(a, undefined, true))).toEqual([
      5_000, 10_000, 20_000, 900_000,
    ]);
  });

  it.each([
    [403, 'retry'],
    [408, 'retry'],
    [409, 'retry'],
    [425, 'retry'],
    [429, 'retry'],
    [500, 'retry'],
    [503, 'retry'],
    [401, 'pause_auth'],
    [400, 'failed'],
    [404, 'failed'],
    [422, 'failed'],
  ])('answer %i means %s', (status, outcome) => {
    expect(outcomeOf(http(status))).toBe(outcome);
  });

  it('keeps the write on anything that is not a refusal by the server', () => {
    expect(outcomeOf(http(400, { code: 'client_day_mismatch' }))).toBe('pause_clock');
    expect(outcomeOf(http(422, { error: 'op_id_reused' }))).toBe('dead');
    for (const kind of ['network', 'timeout', 'decode'] as const) {
      expect(outcomeOf(new ApiError({ kind }))).toBe('retry');
    }
    for (const kind of ['config', 'owner', 'signed_out'] as const) {
      expect(outcomeOf(new ApiError({ kind }))).toBe('stop');
    }
    expect(outcomeOf(new Error('our bug'))).toBe('retry');
  });
});

describe('outbox', () => {
  it('sends oldest first with the op id and owner, then forgets it', async () => {
    const t = setup();
    t.outbox.enqueue(write({ body: { n: 1 } }));
    t.state.now -= 500_000; // the phone's clock moved back: order must not change
    t.outbox.enqueue(write({ body: { n: 2 } }));
    await t.outbox.flush();
    expect(t.sent.map((s) => s.opts.body)).toEqual([{ n: 1 }, { n: 2 }]);
    expect(t.sent[0]!.opts).toMatchObject({ opId: 'op-00000001', asUid: 'u1', method: 'POST' });
    expect(t.repo.list('u1')).toEqual([]);
  });

  it('resends under the same op id after an app kill', async () => {
    const t = setup();
    const id = t.outbox.enqueue(write());
    t.repo.sending(id); // killed while the request was out
    const after = setup(t.db);
    after.outbox.recover();
    await after.outbox.flush();
    expect(after.sent.map((s) => s.opts.opId)).toEqual([id]);
    expect(after.repo.list('u1')).toEqual([]);
  });

  it('a write that never reached the server goes again after 5 s; one the server put off waits 30 s', async () => {
    const t = setup();
    t.outbox.enqueue(write());
    t.replies.push(new ApiError({ kind: 'network' }), http(503));
    await t.outbox.flush();
    expect(t.outbox.nextRetryAt()).toBe(t.state.now + 5_000);
    t.state.now += 5_000;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(2);
    expect(t.outbox.nextRetryAt()).toBe(t.state.now + 60_000);
  });

  it('waits after a failure, keeps order in that domain and lets others through', async () => {
    const t = setup();
    t.outbox.enqueue(write({ body: 1 }));
    t.outbox.enqueue(write({ body: 2 }));
    t.outbox.enqueue(write({ domain: 'salat', path: '/salat/prayer', method: 'PATCH' }));
    t.replies.push(http(503));
    await t.outbox.flush();
    expect(t.sent.map((s) => s.path)).toEqual(['/zikr/increment/batch', '/salat/prayer']);
    await t.outbox.flush();
    expect(t.sent).toHaveLength(2);
    t.state.now += 30_000;
    await t.outbox.flush();
    expect(t.sent.slice(2).map((s) => s.opts.body)).toEqual([1, 2]);
    expect(t.sent[2]!.opts.opId).toBe(t.sent[0]!.opts.opId);
  });

  it('stays in the queue through any number of failures, then is dead, not deleted, after 14 days', async () => {
    const t = setup();
    const id = t.outbox.enqueue(write());
    for (let i = 0; i < 40; i++) {
      t.replies.push(new ApiError({ kind: 'network' }));
      t.state.now += 900_000;
      await t.outbox.flush();
    }
    expect(t.repo.list('u1')[0]).toMatchObject({ state: 'pending', attempts: 40 });
    t.state.now = 1_000_000 + MAX_OP_AGE_MS + 1;
    await t.outbox.flush();
    expect(t.repo.list('u1')[0]).toMatchObject({ id, state: 'dead', lastError: 'too_old' });
    expect(t.events).toEqual([`dead ${id}`]);
  });

  it('keeps every write while the account is closed, and sends them all once it is back on day 20', async () => {
    const store = new Map<string, string>();
    const prefs = {
      getString: (k: string) => store.get(k),
      setString: (k: string, v: string) => void store.set(k, v),
      remove: (k: string) => void store.delete(k),
    };
    const DAY = 24 * 3_600_000;
    const t = setup(undefined, (op) => maxOpAge(op, prefs));
    const ids = [t.outbox.enqueue(write({ body: 1 })), t.outbox.enqueue(write({ body: 2 }))];
    t.outbox.enqueue(write({ domain: 'salat', path: '/salat/prayer', method: 'PATCH' }));
    t.replies.push(http(403, { error: 'account_closed' }));
    await t.outbox.flush();
    // One refusal stops the whole round, and does not count as a try.
    expect(t.sent).toHaveLength(1);
    expect(t.repo.list('u1').map((o) => [o.state, o.attempts])).toEqual(
      Array(3).fill(['pending', 0])
    );

    t.state.owner = null; // the closed screen: nobody to send as
    noteClosed('u1', { deleteAfter: '2027-01-27T10:00:00.000Z', canReopen: true }, prefs);
    t.state.now += 20 * DAY;
    await t.outbox.flush();
    expect(t.repo.list('u1')).toHaveLength(3);

    noteBack('u1', t.state.now, prefs);
    t.state.owner = 'u1';
    await t.outbox.flush();
    expect(t.events.filter((e) => e.startsWith('dead'))).toEqual([]);
    expect(t.repo.list('u1')).toEqual([]);
    expect(t.sent.slice(1, 3).map((s) => s.opts.opId)).toEqual(ids);

    // A write made after the return has the usual 14 days; one from before has 28, and no more.
    const later = { ownerUid: 'u1', createdAt: t.state.now + 1 };
    expect(maxOpAge(later, prefs)).toBe(MAX_OP_AGE_MS);
    expect(maxOpAge({ ...later, createdAt: 0 }, prefs)).toBe(MAX_OP_AGE_RETURNED_MS);
    expect(maxOpAge({ ownerUid: 'u2', createdAt: 0 }, prefs)).toBe(MAX_OP_AGE_MS);
  });

  it('deletes a refused write 30 days after it was refused, never a waiting one or a kept path', async () => {
    const t = setup();
    const refused = t.outbox.enqueue(write());
    const note = t.outbox.enqueue(write({ path: '/quran/notes' }));
    t.replies.push(http(400), http(400));
    t.state.now += 10 * 24 * 3_600_000; // refused ten days after it was made
    await t.outbox.flush();
    const refusedAt = t.state.now;
    t.state.now = refusedAt + KEEP_REFUSED_MS;
    const waiting = t.outbox.enqueue(write());
    const left = () => {
      t.outbox.forgetOldRefused(['/quran/notes']);
      return t.repo.list('u1').map((o) => o.id);
    };
    expect(left()).toEqual([refused, note, waiting]);
    t.state.now += 1;
    expect(left()).toEqual([note, waiting]);
    t.state.now += 10 * KEEP_REFUSED_MS;
    expect(left()).toEqual([note, waiting]);
  });

  it('one refused by an earlier version, with no time of its own, counts from when it was made', () => {
    const t = setup();
    const id = t.outbox.enqueue(write());
    t.db.run(`UPDATE outbox SET state = 'failed' WHERE id = ?`, [id]);
    t.state.now += KEEP_REFUSED_MS + 1;
    t.outbox.forgetOldRefused([]);
    expect(t.repo.list('u1')).toEqual([]);
  });

  it('marks a refused write failed and goes on', async () => {
    const t = setup();
    const bad = t.outbox.enqueue(write());
    const good = t.outbox.enqueue(write());
    t.replies.push(http(400));
    await t.outbox.flush();
    expect(t.events).toEqual([`failed ${bad}`, `sent ${good}`]);
    expect(t.repo.list('u1').map((o) => [o.id, o.state])).toEqual([[bad, 'failed']]);
  });

  it('pauses on sign-in and on a wrong date, without a timer or a counted try', async () => {
    for (const [error, why] of [
      [http(401), 'auth'],
      [http(400, { code: 'client_day_mismatch' }), 'clock'],
    ] as const) {
      const t = setup();
      t.outbox.enqueue(write());
      t.outbox.enqueue(write({ domain: 'salat' }));
      t.replies.push(error);
      await t.outbox.flush();
      expect(t.events).toEqual([`paused ${why}`]);
      expect(t.sent).toHaveLength(1);
      expect(t.repo.list('u1')[0]).toMatchObject({
        state: 'pending',
        attempts: 0,
        nextAttemptAt: null,
      });
    }
  });

  it("never sends another account's writes, and keeps them", async () => {
    const t = setup();
    t.outbox.enqueue(write());
    t.state.owner = 'u2';
    await t.outbox.flush();
    t.state.owner = null;
    await t.outbox.flush();
    expect(t.sent).toEqual([]);
    expect(t.repo.foreignCount('u2')).toBe(1);
    t.state.owner = 'u1';
    await t.outbox.flush();
    expect(t.sent).toHaveLength(1);
  });

  it('stops at once when the account changes in the middle of a run', async () => {
    const t = setup();
    t.outbox.enqueue(write());
    t.outbox.enqueue(write());
    t.replies.push(() => {
      t.state.owner = 'u2';
    });
    await t.outbox.flush();
    expect(t.sent).toHaveLength(1);
    expect(t.repo.list('u1')).toHaveLength(1);
  });

  it('joins overlapping flushes, and picks up a write queued during one', async () => {
    const t = setup();
    t.outbox.enqueue(write());
    t.replies.push(() => {
      t.outbox.enqueue(write({ domain: 'salat' }));
      void t.outbox.flush();
    });
    await Promise.all([t.outbox.flush(), t.outbox.flush()]);
    expect(t.sent).toHaveLength(2);
    expect(new Set(t.sent.map((s) => s.opts.opId)).size).toBe(2);
  });
});

describe('outbox nextRetryAt (P4-16: the app wakes the queue at this time)', () => {
  it('is null with nothing waiting, and for a guest', async () => {
    const t = setup();
    expect(t.outbox.nextRetryAt()).toBeNull();
    t.outbox.enqueue(write());
    t.state.owner = null;
    expect(t.outbox.nextRetryAt()).toBeNull();
  });

  it('is the backoff time of a failed write, and null again once it is sent', async () => {
    const t = setup();
    t.outbox.enqueue(write());
    expect(t.outbox.nextRetryAt()).toBeNull(); // waiting, never tried: a flush sends it, no timer needed
    t.replies.push(new TypeError('Network request failed'));
    await t.outbox.flush();
    expect(t.outbox.nextRetryAt()).toBe(t.state.now + 30_000);
    t.state.now += 30_000;
    expect(t.outbox.nextRetryAt()).toBeNull(); // due now, not ahead
    await t.outbox.flush();
    expect(t.repo.list('u1')).toEqual([]);
    expect(t.outbox.nextRetryAt()).toBeNull();
  });

  it('takes the earliest domain head; a later write behind a head does not count', async () => {
    const t = setup();
    t.outbox.enqueue(write({ body: 1 }));
    t.outbox.enqueue(write({ domain: 'salat', path: '/salat/prayer', method: 'PATCH' }));
    t.replies.push(http(503), http(503));
    await t.outbox.flush();
    const first = t.outbox.nextRetryAt();
    t.state.now += 30_000;
    t.replies.push(http(503));
    await t.outbox.flush(); // both heads tried again: zikr fails a second time (60 s), salat goes through
    expect(first).toBe(1_000_000 + 30_000);
    expect(t.outbox.nextRetryAt()).toBe(t.state.now + 60_000);
  });

  it('never for a paused write (sign-in or date), so a timer cannot spin on it', async () => {
    const t = setup();
    t.outbox.enqueue(write());
    t.replies.push(http(401));
    await t.outbox.flush();
    expect(t.events).toContain('paused auth');
    expect(t.outbox.nextRetryAt()).toBeNull();
  });
});

describe('outbox replace (set-semantics settings)', () => {
  const choice = (hijriOffset: number | null): NewOp =>
    write({ domain: 'profile.hijri', method: 'PATCH', path: '/user/me', body: { hijriOffset } });

  it('keeps only the latest waiting choice, and leaves other domains alone', () => {
    const { outbox, repo } = setup();
    outbox.enqueue(write());
    outbox.replace(choice(-1));
    outbox.replace(choice(1));
    const ops = repo.list('u1');
    expect(ops.map((o) => [o.domain, o.body])).toEqual([
      ['zikr', JSON.stringify({ today: '2026-11-29' })],
      ['profile.hijri', JSON.stringify({ hijriOffset: 1 })],
    ]);
    expect(outbox.unsent('u1', 'profile.hijri')).toBe(1);
    expect(outbox.unsent('u2', 'profile.hijri')).toBe(0);
  });

  it('never drops a choice already on its way: the new one follows it', async () => {
    const { outbox, repo, sent } = setup();
    outbox.replace(choice(-1));
    const first = repo.next('u1', 'profile.hijri')!;
    repo.sending(first.id);
    outbox.replace(choice(null));
    expect(outbox.unsent('u1', 'profile.hijri')).toBe(2);
    repo.recover();
    await outbox.flush();
    expect(sent.map((s) => s.opts.body)).toEqual([{ hijriOffset: -1 }, { hijriOffset: null }]);
    expect(sent.every((s) => s.opts.method === 'PATCH' && s.opts.opId)).toBe(true);
    expect(outbox.unsent('u1', 'profile.hijri')).toBe(0);
  });
});

describe('outbox keyed replace (set-semantics writes of one thing)', () => {
  const mark = (key: string, status: string, owner = 'u1'): NewOp & { key: string } => ({
    ...write({
      ownerUid: owner,
      domain: 'salat',
      method: 'PATCH',
      path: '/salat/prayer',
      body: { status },
    }),
    key,
  });
  const bodies = (repo: ReturnType<typeof setup>['repo'], owner = 'u1') =>
    repo.list(owner).map((o) => [o.key, JSON.parse(o.body) as unknown]);

  it('replaces the waiting op of the same key only, for the same account only', () => {
    const { outbox, repo } = setup();
    outbox.enqueue(write());
    outbox.replaceKeyed(mark('fajr', 'completed'));
    outbox.replaceKeyed(mark('isha', 'completed'));
    outbox.replaceKeyed(mark('fajr', 'missed'));
    outbox.replaceKeyed(mark('fajr', 'kaza', 'u2'));
    expect(bodies(repo)).toEqual([
      [null, { today: '2026-11-29' }],
      ['isha', { status: 'completed' }],
      ['fajr', { status: 'missed' }],
    ]);
    expect(bodies(repo, 'u2')).toEqual([['fajr', { status: 'kaza' }]]);
  });

  it('lets merge see the latest unsent body, including one on its way, and keeps that one', async () => {
    const { outbox, repo, sent } = setup();
    outbox.replaceKeyed(mark('fajr', 'completed'));
    repo.sending(repo.next('u1', 'salat')!.id);
    const seen: unknown[] = [];
    outbox.replaceKeyed(mark('fajr', 'completed'), (earlier) => {
      seen.push(earlier);
      return { status: 'completed', merged: true };
    });
    expect(seen).toEqual([{ status: 'completed' }]);
    expect(outbox.unsentOps('u1', 'salat').map((o) => o.state)).toEqual(['sending', 'pending']);
    repo.recover();
    await outbox.flush();
    expect(sent.map((s) => s.opts.body)).toEqual([
      { status: 'completed' },
      { status: 'completed', merged: true },
    ]);
  });

  it('does not merge with a write the server refused', () => {
    const { outbox, repo } = setup();
    const id = outbox.replaceKeyed(mark('fajr', 'completed'));
    repo.close(id, 'failed', 'HTTP 400', 0);
    const merge = jest.fn((e: unknown) => e);
    outbox.replaceKeyed(mark('fajr', 'missed'), merge);
    expect(merge).not.toHaveBeenCalled();
    expect(outbox.unsentOps('u1', 'salat').map((o) => JSON.parse(o.body) as unknown)).toEqual([
      { status: 'missed' },
    ]);
    expect(repo.list('u1')).toHaveLength(2);
  });
});
