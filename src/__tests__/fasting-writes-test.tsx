import type { DatabaseSync } from 'node:sqlite';

import {
  fetchFastingHistory,
  fetchFastingLog,
  fetchFastingSummary,
  fetchTarawihNights,
} from '@/features/fasting/api/fasting';
import { historySpan } from '@/features/fasting/hooks/useFastingReads';
import {
  historyAsShown,
  isHaramRefusal,
  logAsShown,
  tarawihAsShown,
  type ClearBody,
  type FastingOp,
  type HijriDay,
  type LogBody,
  type LogFastVars,
  type TarawihBody,
} from '@/features/fasting/logic/writes';
import { createFastingWrites } from '@/features/fasting/store';
import type { FastingLog } from '@/features/fasting/types';
import { api } from '@/lib/api';
import type { RequestOptions } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { createAppQueryClient } from '@/lib/query';
import type { OutboxListener } from '@/sync/appOutbox';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';

import { openMigrated, runner } from '../../jest/sqlite';

// P7-04: fasting and tarawih writes through the outbox (web `hooks/useFasting.ts`, `coalesce: 'replace'`), the
// Hijri day each fast carries (P7-02) and the server's `fast_day_haram` refusal, plus the reads' parameters.

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
jest.mock('@/sync/appOutbox', () => ({
  appOutbox: jest.fn(),
  subscribeAppOutbox: jest.fn(),
  queueAccount: jest.fn(),
}));
const request = api.request as jest.Mock;

const DAY = '2027-02-20';
const T0 = Date.UTC(2027, 1, 20, 17, 50); // 23:50 in Dhaka
const RAMADAN_13: HijriDay = { year: 1448, month: 9, day: 13, certain: false };
const EID: HijriDay = { year: 1448, month: 10, day: 1, certain: true };
const FORECAST_EID: HijriDay = { ...EID, certain: false };

type Reply = Error | 'hang' | undefined;

const databases: DatabaseSync[] = [];
afterEach(() => {
  databases.splice(0).forEach((d) => d.close());
});

/** One app run over the given database (a kill keeps only the file). `hijri` is the Hijri day the settings give. */
function launch(
  sqlite: DatabaseSync,
  shared: { now: number; owner: string | null; hijri: Record<string, HijriDay> }
) {
  const sent: { path: string; opts: RequestOptions }[] = [];
  const replies: Reply[] = [];
  const ctl: { always: Reply } = { always: undefined };
  const outboxListeners = new Set<OutboxListener>();
  let n = 0;
  const outbox = createOutbox({
    repo: createOutboxRepo(runner(sqlite)),
    request: (path, opts) => {
      sent.push({ path, opts });
      const r = replies.length > 0 ? replies.shift() : ctl.always;
      if (r === 'hang') return new Promise(() => undefined);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve({ ok: true });
    },
    owner: () => shared.owner,
    newId: () => `op-${Math.random().toString(36).slice(2, 10)}-${++n}`,
    now: () => shared.now,
    onSent: (op) => outboxListeners.forEach((l) => l({ type: 'sent', op })),
    onGivenUp: (op, state) => outboxListeners.forEach((l) => l({ type: 'given_up', op, state })),
  });
  outbox.recover();
  const qc = createAppQueryClient();
  const writes = createFastingWrites({
    outbox: () => Promise.resolve(outbox),
    account: () => shared.owner,
    cacheOwner: () => shared.owner,
    subscribeOwner: () => () => undefined,
    subscribeOutbox: (l) => {
      outboxListeners.add(l);
      return () => outboxListeners.delete(l);
    },
    queryClient: () => qc,
    hijriDayOf: (date) => shared.hijri[date] ?? RAMADAN_13,
  });
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await outbox.flush();
  };
  return { sent, replies, ctl, outbox, qc, writes, settle };
}

async function setup(owner: string | null = 'user-a') {
  const sqlite = await openMigrated();
  databases.push(sqlite);
  const shared = { now: T0, owner, hijri: {} as Record<string, HijriDay> };
  const app = launch(sqlite, shared);
  await app.writes.start();
  return { sqlite, shared, ...app };
}

const fast = (over: Partial<LogFastVars> = {}): LogFastVars => ({
  date: DAY,
  category: 'ramadan',
  status: 'completed',
  ...over,
});
const offline = () => new ApiError({ kind: 'network' });
const http = (status: number, body: unknown = {}) => httpError(status, body, null);

beforeEach(() => request.mockReset());

describe('fasting writes: what is sent', () => {
  it("a fast goes to PUT /fasting/log with the person's Hijri day of that date", async () => {
    const t = await setup();
    await t.writes.logFast(fast({ hijri: '13 Ramaḍān 1448' }));
    await t.settle();
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]).toMatchObject({
      path: '/fasting/log',
      opts: {
        method: 'PUT',
        asUid: 'user-a',
        body: {
          date: DAY,
          category: 'ramadan',
          status: 'completed',
          hijri: '13 Ramaḍān 1448',
          hijriDay: RAMADAN_13,
        },
      },
    });
    expect(t.sent[0]!.opts.opId).toMatch(/^op-/);
    // Never the old tarawih path: a fast write carries no tarawih flag.
    expect(t.sent[0]!.opts.body).not.toHaveProperty('tarawih');
  });

  it('log, change category, mark completed, mark broken offline: one op, the last state', async () => {
    const t = await setup();
    t.ctl.always = offline();
    // Each offline attempt has failed before the next tap, as between real taps.
    for (const [category, status] of [
      ['voluntary', 'intended'],
      ['qada', 'intended'],
      ['qada', 'completed'],
      ['qada', 'broken'],
    ] as const) {
      await t.writes.logFast(fast({ category, status }));
      await t.settle();
    }
    const unsent = t.writes.get().ops;
    expect(unsent).toHaveLength(1);
    expect(unsent[0]).toMatchObject({ kind: 'log', body: { category: 'qada', status: 'broken' } });
    t.ctl.always = undefined;
    t.shared.now += 60 * 60_000;
    await t.outbox.flush();
    expect(t.sent.at(-1)!.opts.body).toMatchObject({ category: 'qada', status: 'broken' });
    expect(t.writes.get().ops).toEqual([]);
  });

  it('a clear after a log replaces it: one DELETE with the date in the query', async () => {
    const t = await setup();
    t.ctl.always = offline();
    await t.writes.logFast(fast());
    await t.settle();
    await t.writes.clearFast(DAY);
    await t.settle();
    expect(t.writes.get().ops.map((o) => o.kind)).toEqual(['clear']);
    t.ctl.always = undefined;
    t.shared.now += 60 * 60_000;
    await t.outbox.flush();
    expect(t.sent.at(-1)).toMatchObject({
      path: `/fasting/log?date=${DAY}`,
      opts: { method: 'DELETE', body: { date: DAY } },
    });
    // Tried offline and then sent: one op, under one id.
    const deletes = t.sent.filter((s) => s.opts.method === 'DELETE');
    expect(new Set(deletes.map((s) => s.opts.opId)).size).toBe(1);
    expect(t.writes.get().ops).toEqual([]);
  });

  it('tarawih goes to PUT /fasting/tarawih and never touches the fast of that date', async () => {
    const t = await setup();
    t.ctl.always = offline();
    await t.writes.logFast(fast({ status: 'intended' }));
    await t.writes.setTarawih({ night: DAY, tarawih: true });
    await t.settle();
    const ops = t.writes.get().ops;
    expect(ops.map((o) => o.kind)).toEqual(['log', 'tarawih']);
    const server: FastingLog = { date: DAY, category: 'qada', status: 'completed' };
    // The night's mark leaves the date's fast as the log op set it; the tarawih op alone leaves it as it was.
    expect(logAsShown(server, DAY, ops.slice(1))).toBe(server);
    t.ctl.always = undefined;
    t.shared.now += 60 * 60_000;
    await t.outbox.flush();
    const tarawih = t.sent.filter((s) => s.path === '/fasting/tarawih');
    expect(tarawih.at(-1)!.opts).toMatchObject({
      method: 'PUT',
      body: { night: DAY, tarawih: true },
    });
  });

  it('marking and un-marking a night offline sends one op, the last state', async () => {
    const t = await setup();
    t.ctl.always = offline();
    await t.writes.setTarawih({ night: DAY, tarawih: true });
    await t.settle();
    await t.writes.setTarawih({ night: DAY, tarawih: false });
    await t.settle();
    expect(t.writes.get().ops).toEqual([
      expect.objectContaining({ kind: 'tarawih', body: { night: DAY, tarawih: false } }),
    ]);
  });

  it('a guest tap queues nothing (fasting needs an account, as on the website)', async () => {
    const t = await setup(null);
    expect(await t.writes.logFast(fast())).toBeNull();
    expect(await t.writes.setTarawih({ night: DAY, tarawih: true })).toBeNull();
    expect(t.sent).toEqual([]);
  });
});

describe('the day a queued fast keeps', () => {
  it('a fast tapped at 23:50 and sent after midnight keeps its date and the Hijri day seen at the tap', async () => {
    const t = await setup();
    t.ctl.always = offline();
    await t.writes.logFast(fast());
    await t.settle();
    // Past midnight, and the settings now give another Hijri day for that date (a record arrived).
    t.shared.now += 20 * 60_000;
    t.shared.hijri[DAY] = { year: 1448, month: 9, day: 12, certain: true };
    t.ctl.always = undefined;
    t.shared.now += 60 * 60_000;
    await t.outbox.flush();
    expect(t.sent.at(-1)!.opts.body).toMatchObject({ date: DAY, hijriDay: RAMADAN_13 });
  });
});

describe('an app kill', () => {
  it('a fast and a tarawih night logged offline, app killed, reopened online: each arrives once', async () => {
    const t = await setup();
    t.ctl.always = offline();
    await t.writes.logFast(fast());
    await t.writes.setTarawih({ night: DAY, tarawih: true });
    await t.settle();
    const before = t.sent.length;

    const next = launch(t.sqlite, t.shared);
    await next.writes.start();
    expect(next.writes.get().ops.map((o) => o.kind)).toEqual(['log', 'tarawih']);
    t.shared.now += 60 * 60_000;
    await next.outbox.flush();
    await next.outbox.flush();
    expect(next.sent.map((s) => s.path)).toEqual(['/fasting/log', '/fasting/tarawih']);
    expect(next.writes.get().ops).toEqual([]);
    expect(before).toBeGreaterThan(0);
  });
});

describe("the server's fast_day_haram refusal (P7-02)", () => {
  it('a fast on a certain Eid: failed, not retried, told as that day, not as "could not be saved"', async () => {
    const t = await setup();
    t.shared.hijri['2027-03-09'] = EID;
    t.ctl.always = http(400, { ok: false, error: 'Validation failed', code: 'fast_day_haram' });
    await t.writes.logFast(fast({ date: '2027-03-09', category: 'voluntary' }));
    await t.settle();
    t.shared.now += 60 * 60_000;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(1);
    expect(t.writes.get()).toMatchObject({ ops: [], dropped: 0, haramRefused: ['2027-03-09'] });
    t.writes.dismissHaramRefused();
    expect(t.writes.get().haramRefused).toEqual([]);
  });

  it('another refusal is "could not be saved"', async () => {
    const t = await setup();
    t.ctl.always = http(400, { ok: false, error: 'Unknown vow' });
    await t.writes.logFast(fast({ category: 'nadhr', vowId: 'gone' }));
    await t.settle();
    expect(t.writes.get()).toMatchObject({
      ops: [],
      dropped: 1,
      droppedKind: 'log',
      haramRefused: [],
    });
  });

  it('only a certain ḥarām day is read as that refusal', () => {
    const log = (hijriDay: HijriDay): FastingOp => ({
      id: 'x',
      kind: 'log',
      body: { ...fast(), hijriDay } as LogBody,
    });
    expect(isHaramRefusal(log(EID))).toBe(true);
    expect(isHaramRefusal(log({ ...EID, month: 12, day: 13 }))).toBe(true);
    expect(isHaramRefusal(log(FORECAST_EID))).toBe(false);
    expect(isHaramRefusal(log({ ...EID, month: 12, day: 9 }))).toBe(false);
    expect(isHaramRefusal({ id: 'y', kind: 'clear', body: { date: DAY } as ClearBody })).toBe(
      false
    );
  });
});

describe('the reads as shown (the web onMutate)', () => {
  const op = (kind: FastingOp['kind'], body: LogBody | ClearBody | TarawihBody): FastingOp =>
    ({ id: kind, kind, body }) as FastingOp;
  const logOp = (over: Partial<LogBody> = {}) =>
    op('log', { ...fast(), hijriDay: RAMADAN_13, ...over } as LogBody);

  it('a day: a log over no fast, over a fast (tarawih kept), and a clear', () => {
    expect(logAsShown(null, DAY, [logOp()])).toEqual({
      date: DAY,
      category: 'ramadan',
      status: 'completed',
    });
    const old: FastingLog = {
      _id: 'r1',
      date: DAY,
      category: 'ramadan',
      status: 'intended',
      tarawih: true,
    };
    expect(logAsShown(old, DAY, [logOp({ category: 'voluntary' })])).toEqual({
      _id: 'r1',
      date: DAY,
      category: 'voluntary',
      voluntaryKind: 'general',
      status: 'completed',
      tarawih: true,
    });
    expect(logAsShown(old, DAY, [logOp(), op('clear', { date: DAY })])).toBeNull();
    expect(logAsShown(old, '2027-02-21', [logOp()])).toBe(old);
    expect(logAsShown(undefined, DAY, [])).toBeUndefined();
  });

  it('history: queued fasts inside the window are added in date order, a clear removes, outside left out', () => {
    const server: FastingLog[] = [
      { date: '2027-02-18', category: 'ramadan', status: 'completed' },
      { date: '2027-02-21', category: 'ramadan', status: 'intended' },
    ];
    const { from, to } = historySpan(90, DAY);
    expect(to).toBe('2027-02-21');
    const shown = historyAsShown(
      server,
      [
        logOp(),
        op('clear', { date: '2027-02-18' }),
        logOp({ date: '2026-01-01' }),
        op('tarawih', { night: '2027-02-19', tarawih: true }),
      ],
      from,
      to
    );
    expect(shown?.map((l) => [l.date, l.status])).toEqual([
      ['2027-02-20', 'completed'],
      ['2027-02-21', 'intended'],
    ]);
    expect(historyAsShown(server, [], from, to)).toBe(server);
  });

  it('tarawih nights: marked and un-marked, newest first', () => {
    const server = ['2027-02-19', '2027-02-18'];
    expect(
      tarawihAsShown(server, [
        op('tarawih', { night: DAY, tarawih: true }),
        op('tarawih', { night: '2027-02-18', tarawih: false }),
      ])
    ).toEqual([DAY, '2027-02-19']);
    expect(tarawihAsShown(server, [])).toBe(server);
  });
});

describe('the reads send their day and timezoneOffset', () => {
  it('each read names the fast date it is about and the offset', async () => {
    request.mockResolvedValue({ ok: true, log: null, logs: [], nights: [] });
    await fetchFastingLog('u', DAY);
    await fetchFastingSummary('u', DAY);
    await fetchFastingHistory('u', 900, DAY);
    await fetchTarawihNights('u');
    const calls = request.mock.calls as [string, RequestOptions][];
    expect(calls.map(([p]) => p)).toEqual([
      '/fasting',
      '/fasting/summary',
      '/fasting/history',
      '/fasting/tarawih',
    ]);
    for (const [, opts] of calls) {
      expect(opts.asUid).toBe('u');
      expect(opts.query?.timezoneOffset).toMatch(/^-?\d+$/);
    }
    expect(calls[0]![1].query).toMatchObject({ date: DAY });
    expect(calls[1]![1].query).toMatchObject({ today: DAY });
    // The server's limit is 400 days.
    expect(calls[2]![1].query).toMatchObject({ days: 400, today: DAY });
  });
});
