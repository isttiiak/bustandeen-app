import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as plainRender, screen } from '@testing-library/react-native';
import type { DatabaseSync } from 'node:sqlite';

import { loadSurah, SURAHS } from '@/content/quran/text';
import { hintStep, recallWords } from '@/features/hifz/logic/recall';
import {
  addOp,
  carriedOver,
  GUEST_HIFZ,
  hifzAfter,
  hifzAsShown,
  type HifzOp,
} from '@/features/hifz/logic/writes';
import { HifzScreen } from '@/features/hifz/screens/HifzScreen';
import type { HifzDay, HifzEntry, HifzState } from '@/features/hifz/types';
import { createHifzWrites, hifzWrites } from '@/features/hifz/writesStore';
import { onScreen } from '@/features/quran/logic/readerText';
import { setLang } from '@/features/settings/langStore';
import type { RequestOptions } from '@/lib/api/client';
import { ApiError, httpError } from '@/lib/api/errors';
import { counterDay } from '@/lib/days';
import { createAppQueryClient, ownedKey, queryClient, setCacheOwner } from '@/lib/query';
import type { OutboxListener } from '@/sync/appOutbox';
import { createOutbox, type Outbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';
import { ToastProvider } from '@/ui/Overlays';

import { openMigrated, runner } from '../../jest/sqlite';

// P6-10: hifz (web `pages/QuranHifz.tsx`, `hooks/useHifz.ts`, `backend/src/services/hifz.service.ts`), over the real outbox on
// a real database; only the network answers are made up.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const router = { push: (to: unknown) => mockPush(to) };
  return { useRouter: () => router, useIsFocused: () => true };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-0001' }));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({ api: { request: (...a: unknown[]) => mockRequest(...a) } }));
let mockOutbox: Outbox;
let mockAccount: string | null = null;
const mockHeard = new Set<OutboxListener>();
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => mockAccount,
  syncAccount: () => mockAccount,
  beforeSending: () => undefined,
  subscribeAppOutbox: (l: OutboxListener) => (mockHeard.add(l), () => mockHeard.delete(l)),
  appOutbox: async () => mockOutbox,
}));

const offline = () => new ApiError({ kind: 'network' });
const DAY = '2026-12-25';
const entry = (
  surah: number,
  ayah: number,
  state: HifzState = 'new',
  dueDate = DAY
): HifzEntry => ({
  surah,
  ayah,
  state,
  dueDate,
});
const day = (over: Partial<HifzDay> = {}): HifzDay => ({ ...GUEST_HIFZ, ...over });
const at = (surah: number, ayah: number, date = DAY) => ({ surah, ayah, date });

let sqlite: DatabaseSync;
let now = 0;
let answer: Error | null = null;
const sent: { path: string; opts: RequestOptions }[] = [];
let ids = 0;

/** The outbox as one app run has it: a second one over the same database is the app after a kill. */
function openOutbox(): Outbox {
  const box = createOutbox({
    repo: createOutboxRepo(runner(sqlite)),
    request: async (path, opts) => {
      sent.push({ path, opts });
      if (answer) throw answer;
      return { ok: true };
    },
    owner: () => mockAccount,
    newId: () => `op-${String(++ids).padStart(8, '0')}`,
    now: () => now,
    onSent: (op) => mockHeard.forEach((l) => l({ type: 'sent', op })),
    onGivenUp: (op, state) => mockHeard.forEach((l) => l({ type: 'given_up', op, state })),
  });
  box.recover();
  return box;
}
const bodies = () => sent.map((s) => [s.opts.method, s.path, s.opts.body]);

beforeAll(async () => {
  sqlite = await openMigrated();
  mockOutbox = openOutbox();
});
afterAll(() => sqlite.close());
beforeEach(async () => {
  sqlite.exec('DELETE FROM outbox');
  now = Date.UTC(2026, 11, 25, 12);
  answer = null;
  sent.length = 0;
  mockPush.mockClear();
  mockRequest.mockReset();
  await act(async () => setLang('en'));
});
afterEach(() => {
  mockAccount = null;
  setCacheOwner(null);
  queryClient().clear();
});

describe('the numbers with unsent writes over them', () => {
  const start = day({
    due: [entry(2, 255, 'learning', '2026-12-20'), entry(112, 1)],
    totals: { new: 1, learning: 1, consolidating: 0, solid: 0, total: 2 },
    surahs: [
      { surah: 2, memorised: 1, solid: 0 },
      { surah: 112, memorised: 1, solid: 0 },
    ],
  });

  it('the next āyah joins the list, due today, and the one after it is offered', () => {
    const d = hifzAfter(start, DAY, { kind: 'next', body: at(1, 7) });
    expect(d.nextNew).toEqual({ surah: 2, ayah: 1 });
    expect(d.today.newCount).toBe(1);
    expect(d.totals).toMatchObject({ new: 2, total: 3 });
    expect(d.due).toEqual([start.due[0], entry(1, 7), start.due[1]]);
    expect(d.surahs.map((s) => s.surah)).toEqual([1, 2, 112]);
  });

  it('āyāt already in the list are passed over, as the server does; the whole muṣḥaf offers none', () => {
    const due = [entry(1, 1), entry(1, 2)];
    expect(hifzAsShown(day({ due }), DAY, []).nextNew).toEqual({ surah: 1, ayah: 3 });
    const last: HifzOp = { kind: 'next', body: at(114, 6) };
    expect(hifzAsShown(day(), DAY, [last]).nextNew).toEqual({ surah: 1, ayah: 1 });
    const totals = { ...GUEST_HIFZ.totals, total: 6236 };
    expect(hifzAsShown(day({ totals }), DAY, []).nextNew).toBeNull();
  });

  it('one added twice counts once', () => {
    expect(hifzAfter(start, DAY, { kind: 'add', body: at(112, 1) })).toEqual(start);
  });

  it('a reviewed āyah leaves the list and no state or date is guessed', () => {
    const d = hifzAfter(start, DAY, {
      kind: 'review',
      body: { ...at(2, 255), result: 'easy' },
    });
    expect(d.due).toEqual([start.due[1]]);
    expect(d.today.revisionCount).toBe(1);
    expect(d.totals).toEqual(start.totals);
  });

  it('work of another day does not count today', () => {
    const early = '2026-12-22';
    const d = hifzAsShown(start, DAY, [
      { kind: 'next', body: at(1, 1, early) },
      { kind: 'review', body: { ...at(112, 1, early), result: 'forgot' } },
    ]);
    expect(d.today).toEqual({ newCount: 0, revisionCount: 0 });
    expect(carriedOver(day({ today: { newCount: 3, revisionCount: 9 } })).today).toEqual({
      newCount: 0,
      revisionCount: 0,
    });
  });

  it('a removed one is taken off its state and its surah', () => {
    const d = hifzAfter(start, DAY, { kind: 'remove', body: { surah: 2, ayah: 255 } });
    expect(d.totals).toMatchObject({ learning: 0, total: 1 });
    expect(d.surahs).toEqual([{ surah: 112, memorised: 1, solid: 0 }]);
  });

  it('an āyah that does not exist is never queued', () => {
    const clock = { today: DAY, timezoneOffset: 360 };
    expect(() => addOp('a', { surah: 1, ayah: 8 }, 'manual', clock)).toThrow('does not exist');
  });
});

describe('the words to recall', () => {
  it('joined, are the text of every āyah, and no pause mark stands alone', () => {
    for (const { number } of SURAHS) {
      for (const text of loadSurah(number).ayahs) {
        const words = recallWords(text);
        expect(words.join(' ')).toBe(onScreen(text));
        expect(words.some((w) => /^[\u06D6-\u06DC]/.test(w))).toBe(false);
      }
    }
  });
  it('a press of the hint always shows something', () => {
    expect([1, 4, 15, 128].map(hintStep)).toEqual([1, 1, 2, 13]);
  });
});

describe('hifz writes on their way', () => {
  let today = DAY;
  const run = async () => {
    const qc = createAppQueryClient();
    const box = openOutbox();
    const writes = createHifzWrites({
      outbox: async () => box,
      account: () => mockAccount,
      cacheOwner: () => mockAccount,
      subscribeOwner: () => () => undefined,
      subscribeOutbox: (l) => (mockHeard.add(l), () => mockHeard.delete(l)),
      queryClient: () => qc,
      clock: () => ({ today, timezoneOffset: 360 }),
    });
    await writes.start();
    return { writes, box, qc, stop: () => (writes.stop(), qc.clear()) };
  };
  const rest = () => new Promise((d) => setTimeout(d, 5));
  beforeEach(() => {
    mockAccount = 'a';
    today = DAY;
  });

  it('made offline three days ago, survive an app kill and keep their order and their day', async () => {
    today = '2026-12-22';
    const t = await run();
    answer = offline();
    await t.writes.add({ surah: 1, ayah: 1 }, 'next');
    await t.writes.add({ surah: 112, ayah: 1 }, 'manual');
    await t.writes.review({ surah: 1, ayah: 1 }, 'hesitant');
    await t.writes.remove({ surah: 112, ayah: 1 });
    await rest();
    expect(t.writes.get()).toMatchObject({ waitingReviews: 1, dropped: 0 });
    t.stop();

    today = DAY;
    now += 3 * 86_400_000;
    answer = null;
    sent.length = 0;
    const after = await run();
    expect(after.writes.get().waitingReviews).toBe(1);
    await after.box.flush();
    const dated = { date: '2026-12-22', timezoneOffset: 360 };
    expect(bodies()).toEqual([
      ['POST', '/hifz/next', { surah: 1, ayah: 1, ...dated }],
      ['POST', '/hifz/entries', { surah: 112, ayah: 1, ...dated }],
      ['POST', '/hifz/review', { surah: 1, ayah: 1, result: 'hesitant', ...dated }],
      ['DELETE', '/hifz/entries', { surah: 112, ayah: 1, timezoneOffset: 360 }],
    ]);
    expect(after.writes.get()).toMatchObject({ ops: [], waitingReviews: 0 });
    after.stop();
  });

  it('a lost answer is asked again under the same id, so the server counts it once', async () => {
    const t = await run();
    answer = offline();
    await t.writes.review({ surah: 1, ayah: 1 }, 'easy');
    await rest();
    answer = null;
    now += 3_600_000;
    await t.box.flush();
    expect(sent).toHaveLength(2);
    expect(sent[0]!.opts.opId).toBe(sent[1]!.opts.opId);
    t.stop();
  });

  it('a second answer while the first waits is a double tap; after adding it again it is not', async () => {
    const t = await run();
    answer = offline();
    const spot = { surah: 1, ayah: 1 };
    await Promise.all([t.writes.review(spot, 'easy'), t.writes.review(spot, 'forgot')]);
    expect(t.writes.get().ops).toHaveLength(1);
    await t.writes.remove(spot);
    await t.writes.add(spot, 'manual');
    await t.writes.review(spot, 'easy');
    expect(t.writes.get().ops.map((o) => o.kind)).toEqual(['review', 'remove', 'add', 'review']);
    t.stop();
  });

  it('only the last targets are sent', async () => {
    const t = await run();
    answer = offline();
    await t.writes.setTargets({ dailyNewTarget: 5, dailyRevisionTarget: 20 });
    await t.writes.setTargets({ dailyNewTarget: 0, dailyRevisionTarget: 10 });
    await rest();
    expect(t.writes.get().ops).toHaveLength(1);
    expect(t.writes.get().ops[0]!.body).toMatchObject({ dailyNewTarget: 0 });
    t.stop();
  });

  it('once sent, joins the saved copy, which is then read again; one refused is told', async () => {
    const t = await run();
    const key = ownedKey('a', 'hifz', 'day', DAY);
    t.qc.setQueryData(key, day({ due: [entry(1, 1), entry(1, 2)] }));
    await t.writes.review({ surah: 1, ayah: 1 }, 'easy');
    await rest();
    expect(t.qc.getQueryData<HifzDay>(key)!.due).toEqual([entry(1, 2)]);
    expect(t.qc.getQueryState(key)!.isInvalidated).toBe(true);
    // Removed on another device meanwhile.
    answer = httpError(404, { ok: false, error: 'not in your list' }, null);
    await t.writes.review({ surah: 1, ayah: 2 }, 'easy');
    await rest();
    expect(t.writes.get()).toMatchObject({ dropped: 1, ops: [], waitingReviews: 0 });
    t.stop();
  });
});

describe('the screen', () => {
  const settle = () => act(async () => void (await new Promise((d) => setTimeout(d, 30))));
  const show = async () => {
    await plainRender(
      <QueryClientProvider client={queryClient()}>
        <ToastProvider>
          <HifzScreen onBack={jest.fn()} />
        </ToastProvider>
      </QueryClientProvider>
    );
    await settle();
  };
  const press = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  const signIn = (due: HifzEntry[] = [entry(112, 1, 'learning')]) => {
    mockAccount = 'a';
    mockRequest.mockImplementation(async (path: string) =>
      path === '/hifz/summary'
        ? {
            profile: { dailyNewTarget: 3, dailyRevisionTarget: 15 },
            today: { newCount: 1, revisionCount: 4 },
            streak: 6,
            totals: { new: 0, learning: 2, consolidating: 1, solid: 5, total: 8 },
            heatmap: [{ surah: 112, memorised: 4, solid: 3 }],
          }
        : { due, nextNew: { surah: 1, ayah: 1 } }
    );
    setCacheOwner('a');
  };
  afterEach(() => hifzWrites().clearDropped());

  it('shows the server’s numbers of the counter day', async () => {
    signIn();
    await show();
    const query = { today: counterDay(new Date()), timezoneOffset: expect.any(String) as string };
    expect(mockRequest.mock.calls).toEqual([
      ['/hifz/summary', { query, asUid: 'a' }],
      ['/hifz/queue', { query, asUid: 'a' }],
    ]);
    expect(screen.getByLabelText('6 day streak')).toBeTruthy();
    expect(screen.getByText('1 / 3')).toBeTruthy();
    expect(screen.getByText('4 / 15')).toBeTruthy();
    expect(screen.getByText('1 due')).toBeTruthy();
    expect(screen.getByTestId('total-solid')).toHaveTextContent('5');
    expect(screen.getByLabelText('Al-Ikhlaas, 4 / 4, Solid 3')).toBeTruthy();
  });

  it('an āyah is read before it joins the list; "Not yet" adds nothing', async () => {
    signIn([]);
    await show();
    await press('hifz-start');
    expect(screen.getByText(onScreen(loadSurah(1).ayahs[0]!))).toBeTruthy();
    await fireEvent.press(screen.getByText('Not yet'));
    expect(sent).toEqual([]);
    answer = offline();
    await press('hifz-start');
    await press('hifz-confirm');
    expect(bodies()).toMatchObject([['POST', '/hifz/next', { surah: 1, ayah: 1 }]]);
    expect(screen.getByTestId('due-1:1')).toBeTruthy();
    expect(screen.getByTestId('hifz-next')).toHaveTextContent('Āyah 2');
  });

  it('a chosen āyah: only one the surah has', async () => {
    signIn([]);
    await show();
    await press('hifz-pick-open');
    await fireEvent.changeText(screen.getByTestId('hifz-search'), 'ikhl');
    await press('hifz-surah-112');
    await fireEvent.changeText(screen.getByTestId('hifz-ayah'), '5');
    expect(screen.getByTestId('hifz-pick')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('hifz-ayah'), '৪');
    await press('hifz-pick');
    await press('hifz-confirm');
    expect(bodies()).toMatchObject([['POST', '/hifz/entries', { surah: 112, ayah: 4 }]]);
  });

  it('hidden words are not read out; the hint and a tap show them', async () => {
    signIn();
    await show();
    await press('due-112:1');
    const words = recallWords(loadSurah(112).ayahs[0]!);
    expect(words).toHaveLength(4);
    expect(screen.getByLabelText('Word 1, hidden')).toBeTruthy();
    expect(screen.queryByLabelText(words[0]!)).toBeNull();
    await press('hint-more');
    expect(screen.getByLabelText(words[0]!)).toBeTruthy();
    await press('word-3');
    expect(screen.getByLabelText(words[3]!)).toBeTruthy();
    await press('word-3');
    expect(screen.getByLabelText('Word 4, hidden')).toBeTruthy();
    await press('hint-all');
    expect(screen.queryByLabelText(/hidden/)).toBeNull();
    expect(screen.getByTestId('hint-count')).toHaveTextContent('4 / 4');
  });

  it('a review offline leaves the list, counts, and says its next day is still to come', async () => {
    signIn();
    await show();
    answer = offline();
    await press('due-112:1');
    await press('recall-hesitant');
    expect(bodies()).toMatchObject([
      ['POST', '/hifz/review', { surah: 112, ayah: 1, result: 'hesitant' }],
    ]);
    expect(screen.queryByTestId('due-112:1')).toBeNull();
    expect(screen.getByText('5 / 15')).toBeTruthy();
    expect(screen.getByText(/^Reviews kept on this phone: 1\./)).toBeTruthy();
    expect(screen.getByText(/^Nothing due right now/)).toBeTruthy();
  });

  it('removing asks first', async () => {
    signIn();
    await show();
    await press('due-remove-112:1');
    expect(sent).toEqual([]);
    expect(screen.getByText(/^Al-Ikhlaas, āyah 1 and its revision progress/)).toBeTruthy();
    await press('hifz-remove-sure');
    expect(bodies()).toMatchObject([['DELETE', '/hifz/entries', { surah: 112, ayah: 1 }]]);
  });

  it('targets stay within what the server takes', async () => {
    signIn();
    await show();
    await press('hifz-edit');
    await fireEvent.changeText(screen.getByTestId('hifz-new-target'), '999');
    await fireEvent.changeText(screen.getByTestId('hifz-revision-target'), '');
    await press('hifz-targets-save');
    expect(bodies()).toMatchObject([
      ['PATCH', '/hifz/profile', { dailyNewTarget: 200, dailyRevisionTarget: 0 }],
    ]);
  });

  it('a guest sees a new account’s page and is asked to sign in at the first save', async () => {
    await show();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(screen.getByText('0 / 3')).toBeTruthy();
    await press('hifz-start');
    await press('hifz-confirm');
    expect(mockPush).toHaveBeenCalledWith('/sign-in');
    expect(sent).toEqual([]);
  });

  it('in Bangla, with Bangla numbers', async () => {
    await act(async () => setLang('bn'));
    signIn();
    await show();
    expect(screen.getByText('১টি বাকি')).toBeTruthy();
    expect(screen.getByText('৪ / ১৫')).toBeTruthy();
  });
});
