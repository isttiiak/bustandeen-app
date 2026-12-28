import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { DatabaseSync } from 'node:sqlite';
import type { ReactNode } from 'react';

import { useSalatDayLog, useSalatWrites } from '@/features/salat/hooks/useSalatWrites';
import { emptySalatLog } from '@/features/salat/logic/status';
import {
  applySalatOps,
  applyTahajjudOps,
  dayAsShown,
  NAFL_PATH,
  TAHAJJUD_PATH,
  PRAYER_PATH,
  prayerEntryAfter,
  type PrayerBody,
  type SalatOp,
  type UpdatePrayerVars,
} from '@/features/salat/logic/writes';
import { createSalatWrites } from '@/features/salat/store';
import type { NaflType, SalatLog } from '@/features/salat/types';
import { api } from '@/lib/api';
import type { RequestOptions } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { createAppQueryClient, ownedKey, setCacheOwner } from '@/lib/query';
import type { OutboxListener } from '@/sync/appOutbox';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';
import { MAX_OP_AGE_MS } from '@/sync/outbox/rules';

import { openMigrated, runner } from '../../jest/sqlite';

// P4-04: salat writes through the outbox. Ports of the web's `utils/salatOutbox.test.ts` (v5.203.1) over the
// app's one outbox, plus the kill-and-resend case and the optimistic entry of the web's `onMutate`.

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
// The store is given its outbox; the app's own (database, sign-in, app state) is never opened here.
jest.mock('@/sync/appOutbox', () => ({
  appOutbox: jest.fn(),
  subscribeAppOutbox: jest.fn(),
  queueAccount: jest.fn(),
}));
const readLog = api.request as jest.Mock;

const DAY = '2026-03-01';
const T0 = Date.UTC(2026, 2, 1, 1, 0); // 07:00 in Dhaka, after Fajr
const iso = (ms: number) => new Date(ms).toISOString();
const fajr = (status: UpdatePrayerVars['status'], extra: Partial<UpdatePrayerVars> = {}) => ({
  prayer: 'fajr' as const,
  status,
  date: DAY,
  ...extra,
});

type Reply = Error | 'hang' | undefined;

const clients: QueryClient[] = [];
const databases: DatabaseSync[] = [];
afterEach(() => {
  clients.splice(0).forEach((c) => c.clear());
  databases.splice(0).forEach((d) => d.close());
});

/** One app run: a fresh outbox engine, store and cache over the given database (a kill keeps only the file). */
function launch(sqlite: DatabaseSync, shared: { now: number; owner: string | null }) {
  const sent: { path: string; opts: RequestOptions }[] = [];
  const replies: Reply[] = [];
  /** The answer to every request once `replies` is empty (undefined = success). */
  const ctl: { always: Reply } = { always: undefined };
  const outboxListeners = new Set<OutboxListener>();
  const ownerListeners = new Set<() => void>();
  let n = 0;
  const repo = createOutboxRepo(runner(sqlite));
  const outbox = createOutbox({
    repo,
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
  clients.push(qc);
  const writes = createSalatWrites({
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
    now: () => new Date(shared.now),
  });
  const signIn = (uid: string | null) => {
    shared.owner = uid;
    ownerListeners.forEach((l) => l());
  };
  /** Let the engine's own flush (started by a tap) finish. */
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await outbox.flush();
  };
  return { sent, replies, ctl, repo, outbox, qc, writes, signIn, settle };
}

async function setup(owner: string | null = 'user-a') {
  const sqlite = await openMigrated();
  databases.push(sqlite);
  const shared = { now: T0, owner };
  const app = launch(sqlite, shared);
  await app.writes.start();
  return { sqlite, shared, ...app };
}

const bodies = (t: { sent: { opts: RequestOptions }[] }) => t.sent.map((s) => s.opts.body);
const http = (status: number, body: unknown = {}) => httpError(status, body, null);

beforeEach(() => readLog.mockReset());

describe('salat outbox ownership', () => {
  it('tags ops with the account; the same prayer from two accounts is two ops', async () => {
    const t = await setup();
    t.replies.push(new ApiError({ kind: 'network' }), new ApiError({ kind: 'network' }));
    await t.writes.markPrayer(fajr('completed'));
    await t.writes.markPrayer(fajr('missed')); // same account: replaces
    t.signIn('demo-001');
    t.replies.push(new ApiError({ kind: 'network' }));
    await t.writes.markPrayer(fajr('completed'));
    await t.settle();
    const unsent = (uid: string) =>
      t.outbox.unsentOps(uid, 'salat').map((o) => (JSON.parse(o.body) as PrayerBody).status);
    expect(unsent('user-a')).toEqual(['missed']);
    expect(unsent('demo-001')).toEqual(['completed']);
  });

  it("sends only the signed-in account's ops and keeps the others for their account", async () => {
    const t = await setup(null);
    t.signIn('demo-001');
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.markPrayer(fajr('missed'));
    await t.settle();
    t.ctl.always = undefined;
    t.shared.now += 60_000;
    t.signIn('user-a');
    await t.writes.markPrayer({ prayer: 'isha', status: 'completed', date: DAY });
    await t.settle();
    expect(t.sent.slice(1).map((s) => [s.opts.asUid, (s.opts.body as PrayerBody).prayer])).toEqual([
      ['user-a', 'isha'],
    ]);
    expect(t.outbox.unsentOps('user-a', 'salat')).toEqual([]);
    expect(t.outbox.unsentOps('demo-001', 'salat')).toHaveLength(1);
  });

  it('sends nothing while nobody is signed in, and a guest tap queues nothing', async () => {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.markPrayer(fajr('completed'));
    await t.settle();
    t.ctl.always = undefined;
    t.signIn(null);
    t.shared.now += 60_000;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(1);
    expect(await t.writes.markPrayer(fajr('kaza'))).toBeNull();
    expect(t.outbox.unsentOps('user-a', 'salat')).toHaveLength(1);
    t.signIn('user-a');
    await t.outbox.flush();
    expect(t.sent).toHaveLength(2);
    expect(t.outbox.unsentOps('user-a', 'salat')).toEqual([]);
  });
});

describe('salat outbox: retry rules', () => {
  it.each([401, 403, 408, 425, 429, 500, 503])(
    'keeps the tap and the ones behind it on %i',
    async (status) => {
      const t = await setup();
      t.ctl.always = http(status);
      await t.writes.markPrayer(fajr('completed'));
      await t.writes.markPrayer({ prayer: 'isha', status: 'completed', date: DAY });
      await t.settle();
      // Only the first tap is tried (again after a sign-in pause, which has no timer); none behind it.
      expect(t.sent.length).toBeGreaterThan(0);
      expect(t.sent.every((s) => (s.opts.body as PrayerBody).prayer === 'fajr')).toBe(true);
      expect(t.writes.get().ops.map((o) => (o.body as PrayerBody).prayer)).toEqual([
        'fajr',
        'isha',
      ]);
      expect(t.writes.get().dropped).toBe(0);
    }
  );

  it('a mark sent while the first read of its day is on the way stays on screen (phone test, 2026-12-28)', async () => {
    const t = await setup();
    setCacheOwner('user-a');
    // The first read left before the mark: its answer does not have it. The next one does.
    const reads: ((answer: { log: SalatLog }) => void)[] = [];
    readLog.mockImplementation(() => new Promise((done) => reads.push(done)));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={t.qc}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useSalatDayLog(DAY, t.writes), { wrapper });
    await waitFor(() => expect(reads).toHaveLength(1));
    await act(async () => {
      await t.writes.setNafl({ date: DAY, completed: true, types: ['duha'], rakat: 2 });
      await t.settle();
    });
    const done = () => result.current.data?.nafl?.completed;
    await waitFor(() => expect(reads).toHaveLength(2));
    await act(async () => reads[0]!({ log: emptySalatLog(DAY) }));
    expect(done()).toBe(true);
    await act(async () =>
      reads[1]!({
        log: { ...emptySalatLog(DAY), nafl: { completed: true, types: ['duha'], rakat: 2 } },
      })
    );
    await waitFor(() => expect(t.writes.get().ops).toEqual([]));
    expect(done()).toBe(true);
    setCacheOwner(null);
  });

  it('that mark also stays while its day cannot be read, and gives way once it can', async () => {
    const t = await setup();
    setCacheOwner('user-a');
    readLog.mockReset().mockRejectedValue(new ApiError({ kind: 'network' }));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={t.qc}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useSalatDayLog(DAY, t.writes), { wrapper });
    await act(async () => {
      await t.writes.setNafl({ date: DAY, completed: true, types: ['duha'], rakat: 2 });
      await t.settle();
    });
    expect(result.current.data?.nafl?.completed).toBe(true);
    // Taken off on the website meanwhile: the server's word wins as soon as it is here.
    readLog.mockReset().mockResolvedValue({ log: emptySalatLog(DAY) });
    await act(async () => void (await result.current.refetch()));
    await waitFor(() => expect(t.writes.get().ops).toEqual([]));
    expect(result.current.data?.nafl?.completed).toBeFalsy();
    setCacheOwner(null);
  });

  it('tries again after a growing delay and delivers when the server recovers', async () => {
    const t = await setup();
    t.replies.push(http(503), http(503));
    await t.writes.markPrayer(fajr('completed'));
    await t.settle();
    expect(t.sent).toHaveLength(1);
    t.shared.now += 30_000;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(2);
    t.shared.now += 59_000;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(2);
    t.shared.now += 1_000;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(3);
    expect(new Set(t.sent.map((s) => s.opts.opId)).size).toBe(1);
    await waitFor(() => expect(t.writes.get().ops).toEqual([]));
  });

  it('a write the server refuses for good (400) is dropped from the screen, the rest go on, and the person is told', async () => {
    const t = await setup();
    t.qc.setQueryData(ownedKey('user-a', 'salat', 'log', DAY), emptySalatLog(DAY));
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.markPrayer(fajr('completed'));
    await t.writes.markPrayer({ prayer: 'isha', status: 'completed', date: DAY });
    await t.settle();
    t.ctl.always = undefined;
    t.shared.now += 60_000;
    t.replies.push(http(400));
    const before = t.sent.length;
    const invalidate = jest.spyOn(t.qc, 'invalidateQueries');
    await t.outbox.flush();
    expect(t.sent.slice(before).map((s) => (s.opts.body as PrayerBody).prayer)).toEqual([
      'fajr',
      'isha',
    ]);
    expect(t.writes.get()).toMatchObject({ ops: [], dropped: 1 });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ownedKey('user-a', 'salat', 'log', DAY),
    });
    // The refused tap is not shown; the delivered one stays until the fresh copy comes.
    const log = t.qc.getQueryData<SalatLog>(ownedKey('user-a', 'salat', 'log', DAY))!;
    expect(log.prayers.fajr.status).toBe('pending');
    expect(log.prayers.isha.status).toBe('completed');
    t.writes.dismissDropped();
    expect(t.writes.get().dropped).toBe(0);
  });

  it('a tap that waited longer than 14 days is given up and the person is told', async () => {
    const t = await setup();
    t.replies.push(new ApiError({ kind: 'network' }));
    await t.writes.markPrayer(fajr('completed'));
    await t.settle();
    t.shared.now = T0 + MAX_OP_AGE_MS + 1;
    await t.outbox.flush();
    expect(t.sent).toHaveLength(1);
    expect(t.writes.get()).toMatchObject({ ops: [], dropped: 1 });
    expect(t.repo.list('user-a')).toEqual([
      expect.objectContaining({ state: 'dead', lastError: 'too_old' }),
    ]);
  });
});

describe('the moment of a tap', () => {
  const at = Date.UTC(2026, 2, 1, 1, 0);
  const later = Date.UTC(2026, 2, 1, 9, 0);
  const queued = (t: Awaited<ReturnType<typeof setup>>) => t.writes.get().ops[0]!.body;

  async function offline() {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    return t;
  }

  it('an edit before the first tap is sent keeps the first moment', async () => {
    const t = await offline();
    t.shared.now = at;
    await t.writes.markPrayer(fajr('completed'));
    t.shared.now = later;
    await t.writes.markPrayer(fajr('completed', { location: 'mosque' }));
    expect(queued(t)).toMatchObject({ location: 'mosque', prayedAt: iso(at) });
  });

  it('a new status is a new moment', async () => {
    const t = await offline();
    t.shared.now = at;
    await t.writes.markPrayer(fajr('missed'));
    t.shared.now = later;
    await t.writes.markPrayer(fajr('completed'));
    expect(queued(t)).toMatchObject({ status: 'completed', prayedAt: iso(later) });
  });

  it('nafl: a new rakat count keeps the first moment, another prayer is a new one', async () => {
    const t = await offline();
    const nafl = (types: NaflType[], rakat: number, ms: number) => {
      t.shared.now = ms;
      return t.writes.setNafl({ completed: true, types, rakat, date: DAY });
    };
    await nafl(['duha'], 2, at);
    await nafl(['duha'], 4, later);
    expect(queued(t)).toMatchObject({ rakat: 4, completedAt: iso(at) });
    await nafl(['duha', 'ishraq'], 4, later);
    expect(queued(t)).toMatchObject({ types: ['duha', 'ishraq'], completedAt: iso(later) });
    expect(t.writes.get().ops).toHaveLength(1);
  });
});

describe('what a tap sends', () => {
  it('every op carries an op id, the day of the row tapped and the moment, and nothing else', async () => {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.markPrayer(fajr('missed', { missedReason: 'sleep' }));
    await t.writes.setNafl({ completed: true, types: ['duha'], rakat: 2, date: DAY });
    await t.settle();
    t.ctl.always = undefined;
    // Sent three days later: the day is the one captured at the tap, never worked out again.
    t.shared.now = T0 + 3 * 86_400_000;
    await t.outbox.flush();
    const sentOk = t.sent.slice(-2);
    expect(sentOk.map((s) => [s.path, s.opts.method])).toEqual([
      [PRAYER_PATH, 'PATCH'],
      [NAFL_PATH, 'PATCH'],
    ]);
    for (const s of t.sent) expect(s.opts.opId).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(bodies({ sent: sentOk })).toEqual([
      { prayer: 'fajr', status: 'missed', date: DAY, missedReason: 'sleep', prayedAt: iso(T0) },
      { completed: true, types: ['duha'], rakat: 2, date: DAY, completedAt: iso(T0) },
    ]);
  });

  it('refuses a write without the date of its row (a bug, never sent)', async () => {
    const t = await setup();
    await expect(t.writes.markPrayer(fajr('completed', { date: 'today' }))).rejects.toThrow();
    expect(t.repo.list('user-a')).toEqual([]);
  });

  it('once sent: keeps the change on screen and reads again what it touched', async () => {
    const t = await setup();
    const key = (...p: string[]) => ownedKey('user-a', 'salat', ...p);
    t.qc.setQueryData(key('log', DAY), emptySalatLog(DAY));
    const invalidate = jest.spyOn(t.qc, 'invalidateQueries');
    await t.writes.markPrayer(fajr('completed'));
    await t.settle();
    expect(t.qc.getQueryData<SalatLog>(key('log', DAY))!.prayers.fajr.status).toBe('completed');
    expect(invalidate.mock.calls.map((c) => c[0]!.queryKey)).toEqual([
      key('log', DAY),
      key('analytics'),
      key('debt'),
      key('debtUnits'),
      key('debtHistory'),
    ]);
    invalidate.mockClear();
    await t.writes.setNafl({ completed: true, types: ['duha'], rakat: 2, date: DAY });
    await t.settle();
    expect(invalidate.mock.calls.map((c) => c[0]!.queryKey)).toEqual([
      key('log', DAY),
      key('analytics'),
    ]);
  });
});

describe('an app kill', () => {
  it('tap Done, kill: the next start still shows Done, then sends it once under the same id', async () => {
    const t = await setup();
    t.replies.push('hang'); // the request is out when the app dies
    await t.writes.markPrayer(fajr('completed'));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(t.sent).toHaveLength(1);
    const id = t.sent[0]!.opts.opId;

    const next = launch(t.sqlite, t.shared);
    await next.writes.start();
    const shown = applySalatOps(emptySalatLog(DAY), next.writes.get().ops);
    expect(shown.prayers.fajr).toMatchObject({ status: 'completed', prayedAt: iso(T0) });

    await next.outbox.flush();
    await next.outbox.flush();
    expect(next.sent.map((s) => s.opts.opId)).toEqual([id]);
    await waitFor(() => expect(next.writes.get().ops).toEqual([]));
  });
});

describe("the optimistic entry (the web's onMutate)", () => {
  const body = (over: Partial<PrayerBody>): PrayerBody => ({
    prayer: 'fajr',
    status: 'completed',
    date: DAY,
    prayedAt: iso(T0),
    ...over,
  });
  const before = {
    status: 'missed' as const,
    auto: true,
    missedReason: 'sleep' as const,
    qasr: true,
    jam: 'taqdim' as const,
  };

  it('Done or Kaza: place (home by default), tasbeeh, Ayat al-Kursi and window; no reason; auto cleared', () => {
    for (const status of ['completed', 'kaza'] as const) {
      expect(
        prayerEntryAfter(before, body({ status, windowStart: iso(T0), windowEnd: iso(T0 + 1) }))
      ).toEqual({
        status,
        prayedAt: iso(T0),
        location: 'home',
        tasbeeh: false,
        ayatulKursi: false,
        windowStart: iso(T0),
        windowEnd: iso(T0 + 1),
        qasr: true,
        jam: 'taqdim',
      });
    }
    expect(
      prayerEntryAfter(
        before,
        body({ location: 'jamat', tasbeeh: true, ayatulKursi: true, qasr: false, jam: null })
      )
    ).toEqual({
      status: 'completed',
      prayedAt: iso(T0),
      location: 'jamat',
      tasbeeh: true,
      ayatulKursi: true,
      qasr: false,
    });
  });

  it('Miss keeps only its reason; clear keeps nothing, not even the moment', () => {
    const missed = prayerEntryAfter(
      before,
      body({ status: 'missed', missedReason: 'busy', location: 'mosque', windowStart: iso(T0) })
    );
    expect(missed).toEqual({
      status: 'missed',
      prayedAt: iso(T0),
      tasbeeh: false,
      ayatulKursi: false,
      missedReason: 'busy',
    });
    expect(prayerEntryAfter(before, body({ status: 'pending', missedReason: 'busy' }))).toEqual({
      status: 'pending',
      tasbeeh: false,
      ayatulKursi: false,
    });
  });

  it('with no server copy (offline after a restart), queued marks still show over an empty day', () => {
    const ops: SalatOp[] = [{ id: '1', kind: 'prayer', body: body({ status: 'completed' }) }];
    expect(dayAsShown(undefined, DAY, ops)?.prayers.fajr.status).toBe('completed');
    expect(dayAsShown(undefined, '2026-02-28', ops)).toBeUndefined();
    expect(dayAsShown(undefined, DAY, [])).toBeUndefined();
  });

  it('lays ops over the right day only, oldest first, and leaves the rest of the log alone', () => {
    const log = emptySalatLog(DAY);
    const ops: SalatOp[] = [
      { id: '1', kind: 'prayer', body: body({ status: 'missed' }) },
      { id: '2', kind: 'prayer', body: body({ prayer: 'isha', date: '2026-02-28' }) },
      {
        id: '3',
        kind: 'nafl',
        body: { completed: false, types: [], rakat: 2, date: DAY, completedAt: iso(T0) },
      },
      { id: '4', kind: 'prayer', body: body({ status: 'kaza' }) },
    ];
    const out = applySalatOps(log, ops);
    expect(out.prayers.fajr.status).toBe('kaza');
    expect(out.prayers.isha).toEqual({ status: 'pending' });
    expect(out.nafl).toEqual({ completed: false, types: [], rakat: 2 });
    expect(applySalatOps(log, [])).toBe(log);
  });
});

describe('the screen hooks', () => {
  const wrap = (qc: QueryClient) => {
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    return Wrapper;
  };

  it('shows the unsent tap over the day, and how many wait', async () => {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    const { result } = await renderHook(
      () => ({ day: useSalatDayLog(DAY, t.writes), writes: useSalatWrites(t.writes) }),
      { wrapper: wrap(t.qc) }
    );
    await act(async () => {
      await t.writes.markPrayer(fajr('completed'));
    });
    await waitFor(() => expect(result.current.day.data?.prayers.fajr.status).toBe('completed'));
    expect(result.current.writes.ops).toHaveLength(1);
  });
});

// P4-10: Tahajjud by night (web `useSetTahajjud`): one PUT per night through the outbox.
describe('tahajjud writes', () => {
  const NIGHT = '2026-03-02';
  const at = iso(T0);

  it('sends the night (never a prayer date) by PUT with an op id; the latest change of a night replaces it', async () => {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.setTahajjud({ night: NIGHT, done: true, rakat: 2, at, date: '2026-03-01' });
    t.shared.now = T0 + 3_600_000;
    await t.writes.setTahajjud({
      night: NIGHT,
      done: true,
      rakat: 4,
      at: iso(T0 + 3_600_000),
      date: '2026-03-01',
    });
    expect(t.writes.get().ops).toHaveLength(1);
    await t.settle();
    t.ctl.always = undefined;
    t.shared.now = T0 + 86_400_000; // past the retry wait
    await t.outbox.flush();
    const last = t.sent.at(-1)!;
    expect([last.path, last.opts.method]).toEqual([TAHAJJUD_PATH, 'PUT']);
    expect(last.opts.opId).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    // A rakat change is not praying again: the first moment stays.
    expect(last.opts.body).toEqual({ night: NIGHT, done: true, rakat: 4, at, date: '2026-03-01' });
    expect(t.writes.get().ops).toEqual([]);
  });

  it('un-marking sends no moment; marking again after it is a new moment', async () => {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.setTahajjud({ night: NIGHT, done: true, rakat: 2, at, date: '2026-03-01' });
    await t.writes.setTahajjud({ night: NIGHT, done: false, rakat: 2 });
    expect(t.writes.get().ops[0]!.body).toEqual({ night: NIGHT, done: false, rakat: 2 });
    const later = iso(T0 + 60_000);
    await t.writes.setTahajjud({
      night: NIGHT,
      done: true,
      rakat: 2,
      at: later,
      date: '2026-03-01',
    });
    expect(t.writes.get().ops[0]!.body).toMatchObject({ at: later });
  });

  it('survives a kill and is shown on the night only, never on a day log', async () => {
    const t = await setup();
    t.ctl.always = new ApiError({ kind: 'network' });
    await t.writes.setTahajjud({ night: NIGHT, done: true, rakat: 6, at, date: NIGHT });
    const next = launch(t.sqlite, t.shared);
    await next.writes.start();
    const ops = next.writes.get().ops;
    expect(applyTahajjudOps(undefined, NIGHT, ops)).toEqual({
      nights: 0,
      currentStreak: 0,
      bestStreak: 0,
      entry: { rakat: 6, at, date: NIGHT },
    });
    expect(applyTahajjudOps(undefined, '2026-03-03', ops)).toBeUndefined();
    // Its `date` is the moment's date, not a row: the day log of that date is untouched.
    const day = emptySalatLog(NIGHT);
    expect(applySalatOps(day, ops)).toBe(day);
  });

  it("keeps the server's streak and first moment when the rakat changes", () => {
    const server = {
      entry: { rakat: 2, at: '2026-03-01T21:00:00.000Z', date: '2026-03-02' },
      nights: 5,
      currentStreak: 3,
      bestStreak: 4,
    };
    const op: SalatOp = {
      id: 'x',
      kind: 'tahajjud',
      body: { night: NIGHT, done: true, rakat: 8, at, date: '2026-03-01' },
    };
    expect(applyTahajjudOps(server, NIGHT, [op])).toEqual({
      ...server,
      entry: { rakat: 8, at: '2026-03-01T21:00:00.000Z', date: '2026-03-02' },
    });
    expect(
      applyTahajjudOps(server, NIGHT, [{ ...op, body: { ...op.body, done: false } }])
    ).toMatchObject({
      entry: null,
      currentStreak: 3,
    });
  });
});
