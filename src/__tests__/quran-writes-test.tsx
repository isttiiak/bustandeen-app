import type { DatabaseSync } from 'node:sqlite';

import { clearSessionDetails, fetchQuranSummary } from '@/features/quran/api/summary';
import type { QuranSessionBody } from '@/features/quran/logic/session';
import { addAyat, advanceKhatam, ayahIndex, TOTAL_AYAT } from '@/features/quran/logic/ayahRanges';
import { carriedOver, summaryAfter, summaryAsShown } from '@/features/quran/logic/writes';
import type { QuranSummary } from '@/features/quran/types';
import { createQuranWrites, PLACE_REST_MS } from '@/features/quran/writesStore';
import { SURAHS } from '@/content/quran/text';
import { api } from '@/lib/api';
import type { RequestOptions } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { createAppQueryClient, ownedKey } from '@/lib/query';
import type { OutboxListener } from '@/sync/appOutbox';
import { createOutbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';

import { openMigrated, runner } from '../../jest/sqlite';

// P6-06: Quran numbers and their writes through the outbox (web `hooks/useQuran.ts`; the server's `addAyatReading`).

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
jest.mock('@/sync/appOutbox', () => ({
  appOutbox: jest.fn(),
  subscribeAppOutbox: jest.fn(),
  queueAccount: jest.fn(),
}));
const request = api.request as jest.Mock;

const DAY = '2026-12-25';
const NEXT = '2026-12-26';
const T0 = Date.UTC(2026, 11, 25, 12);
const offline = () => new ApiError({ kind: 'network' });

const databases: DatabaseSync[] = [];
const stops: (() => void)[] = [];
afterEach(() => {
  stops.splice(0).forEach((s) => s());
  databases.splice(0).forEach((d) => d.close());
  jest.useRealTimers();
});

const summary = (over: Partial<QuranSummary> = {}, profile = {}): QuranSummary => ({
  profile: {
    dailyGoalAyat: 0,
    currentAyah: 0,
    khatmCount: 0,
    khatamStartedAt: null,
    readerPos: {},
    readerReach: {},
    sessionDetails: true,
    savedDuas: [],
    ...profile,
  },
  todayAyat: 0,
  todayByTrack: { khatam: 0, read: 0, listen: 0 },
  khatam: { last30Ayat: 0, activeDays30: 0, pace: null },
  goalMet: false,
  streak: 0,
  bestStreak: 0,
  last7: [],
  estDaysToKhatm: null,
  bookmarks: [],
  ...over,
});

interface Shared {
  now: number;
  today: string;
  owner: string | null;
}

/** One app run over the given database (a kill keeps only the file). */
function launch(sqlite: DatabaseSync, shared: Shared) {
  const sent: { path: string; opts: RequestOptions }[] = [];
  const net: { answer: Error | 'hang' | null } = { answer: null };
  const heard = new Set<OutboxListener>();
  const outbox = createOutbox({
    repo: createOutboxRepo(runner(sqlite)),
    request: async (path, opts) => {
      sent.push({ path, opts });
      if (net.answer === 'hang') return new Promise(() => undefined);
      if (net.answer) throw net.answer;
      return { ok: true };
    },
    owner: () => shared.owner,
    newId: () => `op-${Math.random().toString(36).slice(2, 12)}`,
    now: () => shared.now,
    onSent: (op) => heard.forEach((l) => l({ type: 'sent', op })),
    onGivenUp: (op, state) => heard.forEach((l) => l({ type: 'given_up', op, state })),
  });
  outbox.recover();
  const qc = createAppQueryClient();
  const reset = jest.fn(async () => undefined);
  const clear = jest.fn(async () => undefined);
  const writes = createQuranWrites({
    outbox: async () => outbox,
    account: () => shared.owner,
    cacheOwner: () => shared.owner,
    subscribeOwner: () => () => undefined,
    subscribeOutbox: (l) => {
      heard.add(l);
      return () => heard.delete(l);
    },
    queryClient: () => qc,
    clock: () => ({ today: shared.today, timezoneOffset: 360 }),
    resetKhatam: reset,
    clearSessionDetails: clear,
  });
  stops.push(() => (writes.stop(), qc.clear()));
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await outbox.flush();
  };
  const bodies = () => sent.map((s) => s.opts.body as Record<string, unknown>);
  return { sent, bodies, net, outbox, qc, reset, clear, writes, settle };
}

async function setup(owner: string | null = 'a') {
  const sqlite = await openMigrated();
  databases.push(sqlite);
  const shared: Shared = { now: T0, today: DAY, owner };
  const app = launch(sqlite, shared);
  await app.writes.start();
  return { sqlite, shared, ...app };
}

beforeEach(() => request.mockReset());

describe('the khatam’s arithmetic (web backend tests, quranTracking.e2e.test.js)', () => {
  it('numbers every āyah of the mushaf', () => {
    expect(ayahIndex(1, 1)).toBe(0);
    expect(ayahIndex(2, 100)).toBe(7 + 99);
    expect(ayahIndex(114, SURAHS[113]!.ayahs)).toBe(TOTAL_AYAT - 1);
  });

  it('adding āyāt merges neighbours and counts only the new ones', () => {
    expect(addAyat([], [3, 4, 5])).toEqual({ ranges: [3, 5], added: 3 });
    expect(addAyat([3, 5], [4, 5, 6])).toEqual({ ranges: [3, 6], added: 1 });
    expect(addAyat([3, 5, 9, 9], [7, 8])).toEqual({ ranges: [3, 5, 7, 9], added: 2 });
    expect(addAyat([3, 5, 7, 9], [6, 6])).toEqual({ ranges: [3, 9], added: 1 });
    expect(addAyat([3, 9], [5])).toEqual({ ranges: [3, 9], added: 0 });
  });

  it('the place crosses only āyāt that were read, in order', () => {
    expect(advanceKhatam(10, [], [10, 11])).toMatchObject({ bookmark: 12, advanced: 2 });
    expect(advanceKhatam(10, [], [7, 8, 9])).toMatchObject({ bookmark: 10, advanced: 0 });
    const early = advanceKhatam(10, [], [15, 16]);
    expect(early).toMatchObject({ bookmark: 10, ahead: [15, 16], advanced: 0 });
    expect(advanceKhatam(10, early.ahead, [10, 11, 12, 13, 14])).toMatchObject({
      bookmark: 17,
      ahead: [],
      advanced: 7,
    });
    expect(advanceKhatam(6234, [], [6234, 6235])).toMatchObject({
      bookmark: 0,
      advanced: 2,
      completed: true,
    });
  });

  const read = (
    s: QuranSummary,
    surah: number,
    ayat: number[],
    track: 'khatam' | 'read' | 'listen',
    date = DAY
  ) =>
    summaryAfter(s, DAY, { kind: 'read', body: { date, count: ayat.length, surah, ayat, track } });

  it('an āyah behind the place never counts again, one ahead counts once', () => {
    let s = summary({}, { dailyGoalAyat: 3, currentAyah: 7 + 99 });
    s = read(s, 2, [100], 'khatam');
    s = read(s, 2, [98, 99, 100], 'khatam');
    expect([s.profile.currentAyah, s.todayAyat, s.goalMet]).toEqual([7 + 100, 1, false]);
    s = read(s, 2, [103], 'khatam');
    s = read(s, 2, [101, 102, 103], 'khatam');
    expect([s.todayAyat, s.todayByTrack.khatam, s.profile.currentAyah]).toEqual([4, 4, 7 + 103]);
    expect(s.goalMet).toBe(true);
  });

  it('batches in the wrong order still move the place', () => {
    let s = read(summary(), 2, [1, 2, 3], 'khatam');
    expect(s.profile.currentAyah).toBe(0);
    s = read(s, 1, [1, 2, 3, 4, 5, 6, 7], 'khatam');
    expect(s.profile.currentAyah).toBe(10);
  });

  it('the three ways share the day and nothing else; finishing starts over', () => {
    let s = read(summary(), 1, [1, 2, 3], 'khatam');
    s = read(s, 1, [1, 2, 3], 'read');
    s = read(s, 1, [1, 2, 3, 4, 5], 'listen');
    expect(s.todayByTrack).toEqual({ khatam: 3, read: 3, listen: 5 });
    expect(s.todayAyat).toBe(11);
    s = read(summary({}, { currentAyah: TOTAL_AYAT - 1 }), 114, [6], 'khatam');
    expect([s.profile.currentAyah, s.profile.khatmCount]).toEqual([0, 1]);
  });

  it('reading of another day moves the khatam, not today’s count', () => {
    const s = read(summary(), 1, [1, 2], 'khatam', '2026-12-24');
    expect([s.todayAyat, s.profile.currentAyah]).toEqual([0, 2]);
  });
});

describe('what is sent', () => {
  it('a reading says which āyāt, on the counter day of the tap, with the time zone', async () => {
    const t = await setup();
    await t.writes.readAyat({
      surah: 112,
      track: 'read',
      ayat: [1, 2, 3, 4],
      completedSurah: true,
    });
    await t.settle();
    expect(t.sent[0]).toMatchObject({
      path: '/quran/read-ayat',
      opts: { method: 'POST', asUid: 'a', opId: expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/) },
    });
    expect(t.bodies()[0]).toEqual({
      date: DAY,
      count: 4,
      surah: 112,
      track: 'read',
      completedSurah: true,
      ayat: [1, 2, 3, 4],
      timezoneOffset: 360,
    });
  });

  it('the same surah read again is another reading; a place, goal or bookmark is only its last state', async () => {
    const t = await setup();
    t.net.answer = offline();
    const w = t.writes;
    for (let i = 0; i < 2; i++) await w.readAyat({ surah: 112, track: 'read', ayat: [1] });
    await w.setResume({ surah: 2, ayah: 5 });
    await w.setResume({ surah: 18, ayah: 9 });
    await w.setResume({ surah: 2, ayah: 7 });
    await w.setProfile({ dailyGoalAyat: 5 });
    await w.setProfile({ currentAyah: 40 });
    await w.setProfile({ dailyGoalAyat: 10 });
    await w.setBookmark({ surah: 2, ayah: 255, saved: true });
    await w.setBookmark({ surah: 2, ayah: 255, saved: false });
    await w.startKhatam();
    await t.settle();
    t.net.answer = null;
    t.sent.length = 0;
    t.outbox.retryNow('a');
    await t.outbox.flush();
    expect(t.sent.map((s) => `${s.opts.method} ${s.path}`)).toEqual([
      'POST /quran/read-ayat',
      'POST /quran/read-ayat',
      'PUT /quran/resume',
      'PUT /quran/resume',
      'PATCH /quran/profile',
      'PATCH /quran/profile',
      'POST /quran/bookmark',
      'POST /quran/khatam/start',
    ]);
    const [, , cave, cow, place, goal, mark] = t.bodies();
    expect(cave).toMatchObject({ surah: 18, ayah: 9 });
    expect(cow).toMatchObject({ surah: 2, ayah: 7 });
    expect(place).toEqual({ currentAyah: 40, timezoneOffset: 360 });
    expect(goal).toEqual({ dailyGoalAyat: 10, timezoneOffset: 360 });
    expect(mark).toMatchObject({ surah: 2, ayah: 255, saved: false });
  });

  it('a dua is sent as the state wanted, once, and shows at once; also over a copy from an older app', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.setDuaBookmark({ duaId: 'dua-yunus', saved: true });
    await t.writes.setDuaBookmark({ duaId: 'dua-musa', saved: true });
    await t.writes.setDuaBookmark({ duaId: 'dua-musa', saved: false });
    await t.settle();
    const saved = (duas: string[] | undefined) =>
      summaryAsShown(summary({}, { savedDuas: duas }), DAY, t.writes.get().ops).profile.savedDuas;
    expect(saved(['dua-musa', 'dua-offspring'])).toEqual(['dua-offspring', 'dua-yunus']);
    expect(saved(['dua-yunus'])).toEqual(['dua-yunus']);
    expect(saved(undefined)).toEqual(['dua-yunus']);
    // The app is killed, and the write goes out in the next run.
    const again = launch(t.sqlite, t.shared);
    await again.writes.start();
    again.outbox.retryNow('a');
    await again.settle();
    expect(again.sent.map((s) => `${s.opts.method} ${s.path}`)).toEqual([
      'POST /quran/dua-bookmark',
      'POST /quran/dua-bookmark',
    ]);
    expect(again.bodies()).toEqual([
      { duaId: 'dua-yunus', saved: true, timezoneOffset: 360 },
      { duaId: 'dua-musa', saved: false, timezoneOffset: 360 },
    ]);
  });

  it('a dua too many is told as a full list', async () => {
    const t = await setup();
    t.net.answer = httpError(400, { code: 'bookmark_limit_reached' }, null);
    await t.writes.setDuaBookmark({ duaId: 'dua-yunus', saved: true });
    await t.settle();
    expect(t.writes.takeDropped()).toBe('savedFull');
  });

  it('refuses an āyah that does not exist before it reaches the queue', async () => {
    const t = await setup();
    await expect(t.writes.readAyat({ surah: 112, track: 'read', ayat: [5] })).rejects.toThrow();
    await expect(t.writes.readAyat({ surah: 112, track: 'read', ayat: [] })).rejects.toThrow();
    await expect(t.writes.setBookmark({ surah: 1, ayah: 8, saved: true })).rejects.toThrow();
    await expect(t.writes.setDuaBookmark({ duaId: 'x', saved: true })).rejects.toThrow();
    expect(t.outbox.unsent('a', 'quran')).toBe(0);
  });

  it('a moving place is saved at once and sent when the reading rests, or on leaving', async () => {
    const t = await setup();
    jest.useFakeTimers();
    for (const ayah of [2, 3, 4]) await t.writes.setResume({ surah: 2, ayah });
    expect(t.outbox.unsent('a', 'quran')).toBe(1);
    expect(t.sent).toEqual([]);
    await jest.advanceTimersByTimeAsync(PLACE_REST_MS);
    expect(t.bodies()).toEqual([{ surah: 2, ayah: 4, timezoneOffset: 360 }]);
    await t.writes.setResume({ surah: 2, ayah: 5 });
    t.writes.sendNow();
    await jest.advanceTimersByTimeAsync(0);
    expect(t.sent).toHaveLength(2);
  });
});

describe('offline, killed, another day, another account', () => {
  it('a reading cut off by a kill is sent again under the same id, with its own day', async () => {
    const t = await setup();
    t.net.answer = 'hang';
    await t.writes.readAyat({ surah: 1, track: 'khatam', ayat: [1, 2] });
    await new Promise((r) => setImmediate(r));
    const first = t.sent[0]!.opts.opId;
    t.shared.today = NEXT;
    t.shared.now += 20 * 3_600_000;
    const again = launch(t.sqlite, t.shared);
    await again.writes.start();
    expect(again.writes.get().ops).toHaveLength(1);
    await again.settle();
    expect(again.sent).toHaveLength(1);
    expect(again.sent[0]!.opts.opId).toBe(first);
    expect(again.bodies()[0]).toMatchObject({ date: DAY, ayat: [1, 2] });
    expect(again.outbox.unsent('a', 'quran')).toBe(0);
  });

  it('what is unsent shows over the saved copy, and stays shown once sent', async () => {
    const t = await setup();
    const key = ownedKey('a', 'quran', 'summary', DAY);
    const yesterday = ownedKey('a', 'quran', 'summary', '2026-12-24');
    t.qc.setQueryData(key, summary({ todayAyat: 3 }, { dailyGoalAyat: 5 }));
    t.qc.setQueryData(yesterday, summary({ todayAyat: 9 }));
    t.net.answer = offline();
    await t.writes.readAyat({ surah: 1, track: 'khatam', ayat: [2] });
    await t.writes.readAyat({ surah: 1, track: 'khatam', ayat: [1] });
    await t.settle();
    const server = () => t.qc.getQueryData<QuranSummary>(key)!;
    expect(server().todayAyat).toBe(3);
    const shown = summaryAsShown(server(), DAY, t.writes.get().ops);
    expect([shown.todayAyat, shown.goalMet, shown.profile.currentAyah]).toEqual([5, true, 2]);
    t.net.answer = null;
    t.outbox.retryNow('a');
    const readAgain = jest.spyOn(t.qc, 'invalidateQueries');
    await t.outbox.flush();
    expect(readAgain).toHaveBeenCalledTimes(1);
    expect(t.writes.get().ops).toEqual([]);
    expect(server()).toMatchObject({ todayAyat: 5, goalMet: true, profile: { currentAyah: 2 } });
    expect(t.qc.getQueryData<QuranSummary>(yesterday)).toMatchObject({ todayAyat: 9 });
    expect(t.qc.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('a sent place changes the copy without calling the other numbers fresh', async () => {
    const t = await setup();
    const key = ownedKey('a', 'quran', 'summary', DAY);
    t.qc.setQueryData(key, summary({}, { readerPos: { '18': 4 } }), { updatedAt: 1000 });
    await t.writes.setResume({ surah: 2, ayah: 8, reach: [1, 11] });
    await t.settle();
    const state = t.qc.getQueryState<QuranSummary>(key)!;
    expect(state.data!.profile.readerPos).toEqual({ '2': 8, '18': 4 });
    expect(state.data!.profile.readerReach).toEqual({ '2': [1, 11] });
    expect([state.dataUpdatedAt, state.isInvalidated]).toEqual([1000, false]);
    await t.writes.setResume({ surah: 2, ayah: 0 });
    await t.settle();
    expect(t.qc.getQueryData<QuranSummary>(key)!.profile.readerPos).toEqual({ '18': 4 });
  });

  it('another account neither sends nor sees them; a guest queues nothing', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.readAyat({ surah: 1, track: 'read', ayat: [1] });
    await t.settle();
    t.net.answer = null;
    t.sent.length = 0;
    t.shared.owner = 'b';
    t.shared.now += 3_600_000;
    const b = launch(t.sqlite, t.shared);
    await b.writes.start();
    await b.settle();
    expect(b.writes.get()).toMatchObject({ owner: 'b', ops: [] });
    expect(b.sent).toEqual([]);
    t.shared.owner = null;
    await expect(b.writes.readAyat({ surah: 1, track: 'read', ayat: [1] })).resolves.toBeNull();
    await expect(b.writes.setResume({ surah: 1, ayah: 2 })).resolves.toBeNull();
    t.shared.owner = 'a';
    const a = launch(t.sqlite, t.shared);
    await a.writes.start();
    await a.settle();
    expect(a.sent.map((s) => s.opts.asUid)).toEqual(['a']);
  });

  it('a refused write goes from the screen and is told; a refused place is not', async () => {
    const t = await setup();
    t.net.answer = httpError(400, {}, null);
    await t.writes.setResume({ surah: 2, ayah: 5 });
    await t.settle();
    expect(t.writes.get()).toMatchObject({ ops: [], dropped: 0 });
    await t.writes.readAyat({ surah: 1, track: 'read', ayat: [1] });
    await t.settle();
    expect(t.writes.get()).toMatchObject({ ops: [], dropped: 1 });
    t.writes.takeDropped();
    expect(t.writes.get().dropped).toBe(0);
  });
});

describe('khatam reset', () => {
  it('sends what waits first, then resets; the completed count stays', async () => {
    const t = await setup();
    const key = ownedKey('a', 'quran', 'summary', DAY);
    t.qc.setQueryData(
      key,
      summary({}, { currentAyah: 6, khatmCount: 2, khatamStartedAt: '2026-12-01T00:00:00.000Z' })
    );
    t.net.answer = offline();
    await t.writes.readAyat({ surah: 1, track: 'khatam', ayat: [7] });
    await t.settle();
    t.net.answer = null;
    t.reset.mockImplementation(async () => {
      expect(t.outbox.unsent('a', 'quran')).toBe(0);
    });
    await t.writes.resetKhatam();
    expect(t.reset).toHaveBeenCalledWith('a');
    expect(t.qc.getQueryData<QuranSummary>(key)!.profile).toMatchObject({
      currentAyah: 0,
      khatmCount: 2,
      khatamStartedAt: null,
    });
  });

  it('offline it does not happen, and is not queued', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.readAyat({ surah: 1, track: 'khatam', ayat: [1] });
    await expect(t.writes.resetKhatam()).rejects.toMatchObject({ kind: 'network' });
    expect(t.reset).not.toHaveBeenCalled();
    expect(t.outbox.unsent('a', 'quran')).toBe(1);
  });
});

describe('session details', () => {
  const session = (over: Partial<QuranSessionBody> = {}): QuranSessionBody => ({
    clientSessionId: 'session-1',
    date: DAY,
    startedAt: '2026-12-25T11:40:00.000Z',
    endedAt: '2026-12-25T12:00:00.000Z',
    activeDurationSec: 900,
    tafsirSec: 60,
    ayahCount: 2,
    pagesRead: 0,
    surahs: [2],
    source: 'read',
    mode: 'free',
    parts: [{ surah: 2, sec: 900, ayat: 2, from: 254, to: 255 }],
    tafsir: [{ surah: 2, ayah: 255, edition: 169, sec: 60 }],
    notesSec: 10,
    notes: [{ surah: 2, ayah: 255, sec: 10 }],
    ...over,
  });
  const bare = { surahs: [], parts: [], tafsir: [], notes: [] };
  /** The server's rule (`saveReadingSession`): what it stores of each session, by the setting when it arrives. */
  const stored = (bodies: Record<string, unknown>[], on: boolean) => {
    const out: Record<string, unknown> = {};
    for (const b of bodies) {
      if ('sessionDetails' in b) on = b.sessionDetails as boolean;
      else out[b.clientSessionId as string] = on ? b.parts : [];
    }
    return out;
  };

  it('the choice shows at once, is kept without a connection, and only the last one is sent', async () => {
    const t = await setup();
    const shown = () => summaryAsShown(summary(), DAY, t.writes.get().ops).profile.sessionDetails;
    t.net.answer = offline();
    await t.writes.setProfile({ sessionDetails: false });
    expect(shown()).toBe(false);
    await t.settle();
    expect(shown()).toBe(false);
    await t.writes.setProfile({ sessionDetails: true });
    await t.writes.setProfile({ sessionDetails: false });
    await t.settle();
    expect(t.outbox.unsent('a', 'quran')).toBe(1);
    t.sent.length = 0;
    t.net.answer = null;
    t.outbox.retryNow('a');
    await t.settle();
    expect(t.sent).toMatchObject([
      { path: '/quran/profile', opts: { method: 'PATCH', body: { sessionDetails: false } } },
    ]);
  });

  it('are sent while they are kept', async () => {
    const t = await setup();
    await t.writes.saveSession(session());
    await t.settle();
    expect(t.bodies()).toEqual([{ ...session(), timezoneOffset: 360 }]);
  });

  it('turned off without a connection: what is read after it waits without them, its time and count stay', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.setProfile({ sessionDetails: false });
    await t.writes.saveSession(session());
    const waiting = t.outbox.unsentOps('a', 'quran').map((o) => JSON.parse(o.body));
    expect(waiting.at(-1)).toEqual({ ...session(), ...bare, timezoneOffset: 360 });
  });

  it('turned off and on again without a connection: what was read in between arrives without them', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.saveSession(session({ clientSessionId: 'before-1' }));
    await t.writes.setProfile({ sessionDetails: false });
    await t.writes.saveSession(session({ clientSessionId: 'while-off' }));
    await t.writes.setProfile({ sessionDetails: true });
    await t.writes.saveSession(session({ clientSessionId: 'after-on' }));
    await t.settle();
    t.sent.length = 0;
    t.net.answer = null;
    t.outbox.retryNow('a');
    await t.settle();
    const { parts } = session();
    expect(stored(t.bodies(), true)).toEqual({
      'before-1': parts,
      'while-off': [],
      'after-on': parts,
    });
  });

  it('are cleared as the account, after the sessions that wait: none arrives later with its details', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.saveSession(session());
    await t.settle();
    t.net.answer = null;
    t.clear.mockImplementation(async () => {
      expect(t.outbox.unsent('a', 'quran')).toBe(0);
    });
    await t.writes.clearSessionDetails();
    expect(t.clear).toHaveBeenCalledWith('a');
    expect(t.sent.at(-1)!.path).toBe('/quran/session');
  });

  it('offline they are not cleared, and the clearing is not queued', async () => {
    const t = await setup();
    t.net.answer = offline();
    await t.writes.saveSession(session());
    await expect(t.writes.clearSessionDetails()).rejects.toMatchObject({ kind: 'network' });
    expect(t.clear).not.toHaveBeenCalled();
    expect(t.outbox.unsentOps('a', 'quran').map((o) => o.path)).toEqual(['/quran/session']);
  });

  it('clearing also drops sessions the server refused, and leaves refused notes', async () => {
    const t = await setup();
    t.net.answer = httpError(400, {}, null);
    await t.writes.saveSession(session());
    await t.settle();
    await t.writes.saveNote({ surah: 1, ayah: 1, text: 'mine' });
    t.net.answer = null;
    expect(t.outbox.refusedOps('a', 'quran')).toHaveLength(2);
    t.clear.mockRejectedValueOnce(offline());
    await expect(t.writes.clearSessionDetails()).rejects.toMatchObject({ kind: 'network' });
    expect(t.outbox.refusedOps('a', 'quran')).toHaveLength(2);
    await t.writes.clearSessionDetails();
    expect(t.outbox.refusedOps('a', 'quran').map((o) => o.path)).toEqual(['/quran/notes']);
  });

  it('a guest has none to clear', async () => {
    const t = await setup(null);
    await expect(t.writes.clearSessionDetails()).rejects.toMatchObject({ kind: 'signed_out' });
    expect(t.clear).not.toHaveBeenCalled();
  });

  it('the server is asked with the website’s request', async () => {
    request.mockResolvedValue({ ok: true, sessions: 3 });
    await clearSessionDetails('a');
    expect(request).toHaveBeenCalledWith('/quran/session-details', {
      method: 'DELETE',
      asUid: 'a',
    });
  });
});

describe('the summary', () => {
  it('is asked for with the counter day and the time zone, as the account', async () => {
    request.mockResolvedValue({ ok: true, todayAyat: 4, profile: { dailyGoalAyat: 9 } });
    const s = await fetchQuranSummary('a', DAY);
    expect(request).toHaveBeenCalledWith('/quran/summary', {
      query: { today: DAY, timezoneOffset: expect.stringMatching(/^-?\d+$/) },
      asUid: 'a',
    });
    // A short answer is filled in, never half there.
    expect(s).toEqual(summary({ todayAyat: 4 }, { dailyGoalAyat: 9 }));
  });

  it('of another day keeps places, bookmarks and khatam, with nothing read today', () => {
    const old = summary(
      {
        todayAyat: 9,
        goalMet: true,
        todayByTrack: { khatam: 9, read: 0, listen: 0 },
        bookmarks: [{ surah: 2, ayah: 255 }],
      },
      { currentAyah: 30, readerPos: { '2': 5 } }
    );
    expect(carriedOver(old)).toEqual({
      ...old,
      todayAyat: 0,
      goalMet: false,
      todayByTrack: { khatam: 0, read: 0, listen: 0 },
    });
  });
});
