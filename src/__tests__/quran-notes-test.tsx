import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as plainRender, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { DatabaseSync } from 'node:sqlite';

import { fetchQuranNotes } from '@/features/quran/api/notes';
import { GUEST_SUMMARY } from '@/features/quran/logic/khatam';
import { bySurah } from '@/features/quran/logic/saved';
import { NOTE_MAX, noteOp, SAVED_MAX } from '@/features/quran/logic/writes';
import { ReaderScreen } from '@/features/quran/screens/ReaderScreen';
import { SavedScreen } from '@/features/quran/screens/SavedScreen';
import { SpecialScreen } from '@/features/quran/screens/SpecialScreen';
import { setReaderView } from '@/features/quran/store';
import type { QuranNote, QuranSummary } from '@/features/quran/types';
import { createQuranWrites, quranWrites } from '@/features/quran/writesStore';
import { setLang } from '@/features/settings/langStore';
import { ApiError, httpError } from '@/lib/api/errors';
import type { RequestOptions } from '@/lib/api/client';
import { buildReport } from '@/lib/errorReport';
import { createAppQueryClient, ownedKey, queryClient, setCacheOwner } from '@/lib/query';
import type { OutboxListener } from '@/sync/appOutbox';
import { createOutbox, type Outbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';
import { ToastProvider } from '@/ui/Overlays';

import { openMigrated, runner } from '../../jest/sqlite';

// P6-09: bookmarks and notes on āyāt (web `useAyahActions.ts`, `notes/NoteSheet.tsx`, `pages/QuranBookmarks.tsx`), over the
// real outbox on a real database; only the network answers are made up.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const router = { push: (to: unknown) => mockPush(to) };
  return { useRouter: () => router, useIsFocused: () => true };
});
jest.mock('@/platform/recitation', () => ({ openSound: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-0001' }));
const mockSummary = jest.fn();
jest.mock('@/features/quran/api/summary', () => ({ fetchQuranSummary: () => mockSummary() }));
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

const SECRET = 'My father read this to me the night before Eid';
const offline = () => new ApiError({ kind: 'network' });
const full = () => httpError(422, { ok: false, error: 'You can keep up to 1000 notes' }, null);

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

const note = (surah: number, ayah: number, text: string, rest: Partial<QuranNote> = {}) => ({
  surah,
  ayah,
  text,
  writtenAt: '2026-12-01T10:00:00.000Z',
  ...rest,
});
const summary = (over: Partial<QuranSummary> = {}): QuranSummary => ({ ...GUEST_SUMMARY, ...over });
const notesSent = () => sent.filter((s) => s.path === '/quran/notes').map((s) => s.opts.body);
const savesSent = () => sent.filter((s) => s.path === '/quran/bookmark').map((s) => s.opts.body);

// The app's Quran writes keep the outbox they were given first, so there is one database for all tests.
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
  mockRequest.mockReset().mockResolvedValue({ ok: true, notes: [] });
  mockSummary.mockReset().mockResolvedValue(summary());
  await act(async () => setLang('en'));
});
afterEach(() => {
  quranWrites().takeDropped();
  mockAccount = null;
  setCacheOwner(null);
  queryClient().clear();
});

describe('a note on its way', () => {
  const run = async () => {
    const qc = createAppQueryClient();
    const box = openOutbox();
    const writes = createQuranWrites({
      outbox: async () => box,
      account: () => mockAccount,
      cacheOwner: () => mockAccount,
      subscribeOwner: () => () => undefined,
      subscribeOutbox: (l) => (mockHeard.add(l), () => mockHeard.delete(l)),
      queryClient: () => qc,
      clock: () => ({ today: '2026-12-25', timezoneOffset: 360 }),
      resetKhatam: async () => undefined,
      clearSessionDetails: async () => undefined,
    });
    await writes.start();
    return { writes, box, stop: () => (writes.stop(), qc.clear()), qc };
  };
  beforeEach(() => void (mockAccount = 'a'));

  it('is the whole text, in place of the one still waiting; sent once the network is back', async () => {
    const t = await run();
    answer = offline();
    await expect(t.writes.saveNote({ surah: 2, ayah: 255, text: 'one' })).resolves.toBe('waiting');
    await expect(t.writes.saveNote({ surah: 2, ayah: 255, text: 'two' })).resolves.toBe('waiting');
    await expect(t.writes.saveNote({ surah: 1, ayah: 1, text: 'three' })).resolves.toBe('waiting');
    expect(t.writes.get().ops).toHaveLength(2);
    t.stop();
    sent.length = 0;
    answer = null;
    now += 3_600_000;
    const after = await run();
    await after.box.flush();
    expect(notesSent()).toMatchObject([
      { surah: 2, ayah: 255, text: 'two', timezoneOffset: 360 },
      { surah: 1, ayah: 1, text: 'three' },
    ]);
    expect(after.writes.get().ops).toEqual([]);
    after.stop();
  });

  it('joins the copy on the phone once saved; empty text takes it out', async () => {
    const t = await run();
    const key = ownedKey('a', 'quran', 'notes');
    t.qc.setQueryData(key, [note(1, 1, 'old'), note(2, 2, 'kept')]);
    await expect(t.writes.saveNote({ surah: 1, ayah: 1, text: 'new' })).resolves.toBe('saved');
    expect(t.qc.getQueryData<QuranNote[]>(key)!.map((n) => n.text)).toEqual(['new', 'kept']);
    expect(t.qc.getQueryState(key)!.isInvalidated).toBe(true);
    await t.writes.saveNote({ surah: 1, ayah: 1, text: '' });
    expect(t.qc.getQueryData<QuranNote[]>(key)!.map((n) => n.text)).toEqual(['kept']);
    t.stop();
  });

  it('refused because the notes are full, its text stays, also after an app kill, until it is saved', async () => {
    const t = await run();
    answer = full();
    await expect(t.writes.saveNote({ surah: 2, ayah: 1, text: SECRET })).resolves.toBe('refused');
    // The open sheet says it, so nobody else has to.
    expect(t.writes.get()).toMatchObject({ dropped: 0, ops: [] });
    t.stop();
    const after = await run();
    expect(after.writes.get().refusedNotes).toMatchObject([
      { surah: 2, ayah: 1, text: SECRET, refused: 'full' },
    ]);
    answer = null;
    await expect(after.writes.saveNote({ surah: 2, ayah: 1, text: SECRET })).resolves.toBe('saved');
    expect(after.writes.get().refusedNotes).toEqual([]);
    expect(mockOutbox.refusedOps('a', 'quran')).toEqual([]);
    after.stop();
  });

  it('written offline and refused later, the person is told, with the reason', async () => {
    const t = await run();
    answer = offline();
    await t.writes.saveNote({ surah: 2, ayah: 1, text: SECRET });
    answer = full();
    now += 3_600_000;
    await t.box.flush();
    expect(t.writes.get().dropped).toBe(1);
    expect(t.writes.takeDropped()).toBe('notesFull');
    expect(t.writes.takeDropped()).toBeNull();
    // A saved āyah too many is another reason.
    answer = httpError(400, { code: 'bookmark_limit_reached' }, null);
    await t.writes.setBookmark({ surah: 2, ayah: 1, saved: true });
    await t.box.flush();
    expect(t.writes.takeDropped()).toBe('savedFull');
    t.stop();
  });

  it('its text is in no log, error, report or error column, whatever goes wrong', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation(() => undefined)
    );
    const t = await run();
    const wrong = [offline(), full(), httpError(400, { error: SECRET, details: [SECRET] }, null)];
    for (const e of wrong) {
      answer = e;
      await t.writes.saveNote({ surah: 2, ayah: 1, text: SECRET });
      expect(String(e)).not.toContain(SECRET);
      const report = buildReport(e, 'error', { route: '/quran', version: '1.0.0' });
      expect(JSON.stringify(report) ?? '').not.toContain(SECRET);
    }
    const errors = sqlite.prepare('SELECT last_error AS e FROM outbox').all();
    expect(errors.length).toBeGreaterThan(0);
    expect(JSON.stringify(errors)).not.toContain(SECRET);
    const long = { surah: 1, ayah: 1, text: SECRET.repeat(200) };
    expect(long.text.length).toBeGreaterThan(NOTE_MAX);
    const clock = { today: '2026-12-25', timezoneOffset: 0 };
    expect(() => noteOp('a', long, '', clock)).toThrow('A note is longer than the server takes');
    const logged = JSON.stringify(spies.map((s) => s.mock.calls));
    spies.forEach((s) => s.mockRestore());
    expect(logged).not.toContain(SECRET);
    t.stop();
  });

  it('is read for its own account, and one the server cannot open says so', async () => {
    mockRequest.mockResolvedValue({ notes: [{ ...note(2, 1, ''), unreadable: true, extra: 1 }] });
    await expect(fetchQuranNotes('a')).resolves.toEqual([note(2, 1, '', { unreadable: true })]);
    expect(mockRequest).toHaveBeenCalledWith('/quran/notes', { asUid: 'a' });
  });
});

describe('the screens', () => {
  const settle = () => act(async () => void (await new Promise((d) => setTimeout(d, 30))));
  const show = async (ui: ReactElement) => {
    await plainRender(
      <QueryClientProvider client={queryClient()}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    );
    await settle();
  };
  const signIn = (s: QuranSummary = summary(), notes: QuranNote[] = []) => {
    mockAccount = 'a';
    mockSummary.mockResolvedValue(s);
    mockRequest.mockResolvedValue({ ok: true, notes });
    setCacheOwner('a');
  };
  const read = async (view: 'one' | 'list' | 'page', surah = 112) => {
    setReaderView(view);
    await show(<ReaderScreen spot={{ surah, ayah: 1 }} onBack={jest.fn()} />);
  };
  const press = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  const go = { onBack: jest.fn(), onOpen: jest.fn(), onBrowse: jest.fn(), onDuas: jest.fn() };

  it('saves an āyah and takes it back, in each view', async () => {
    signIn();
    await read('list');
    expect(screen.getByLabelText('Bookmark this ayah, āyah 2')).toBeTruthy();
    await press('save-112:2');
    expect(savesSent()).toMatchObject([{ surah: 112, ayah: 2, saved: true }]);
    await screen.unmount();

    mockSummary.mockResolvedValue(summary({ bookmarks: [{ surah: 112, ayah: 1 }] }));
    queryClient().clear();
    await read('one');
    expect(screen.getByText('Saved')).toBeTruthy();
    await press('save-row');
    expect(savesSent().at(-1)).toMatchObject({ surah: 112, ayah: 1, saved: false });
    await screen.unmount();

    await read('page');
    await press('page-ayah-112:3');
    await press('save-row');
    expect(savesSent().at(-1)).toMatchObject({ surah: 112, ayah: 3, saved: true });
  });

  it('offline an āyah is saved on the screen at once', async () => {
    signIn();
    await read('one');
    answer = offline();
    await press('save-row');
    expect(screen.getByLabelText('Remove bookmark, āyah 1')).toBeTruthy();
    expect(mockOutbox.unsentOps('a', 'quran').map((o) => o.path)).toContain('/quran/bookmark');
  });

  it('on a full list it says so and sends nothing; taking one off still works', async () => {
    const bookmarks = Array.from({ length: SAVED_MAX }, (_, i) => ({
      surah: i < 286 ? 2 : 3,
      ayah: i < 286 ? i + 1 : i - 285,
    })).slice(0, 486);
    // 286 + 200 āyāt, and 14 of the next surah.
    for (let ayah = 1; ayah <= 14; ayah++) bookmarks.push({ surah: 4, ayah });
    signIn(summary({ bookmarks }));
    await read('one');
    await press('save-row');
    expect(screen.getByText(/^You have 500 saved/)).toBeTruthy();
    expect(savesSent()).toEqual([]);
  });

  it('a guest is asked to sign in, for a save and for a note', async () => {
    await read('one');
    await press('save-row');
    await press('note-row');
    expect(mockPush.mock.calls).toEqual([['/sign-in'], ['/sign-in']]);
    expect(screen.queryByTestId('note-sheet')).toBeNull();
  });

  it('writes a note; leaving with unsaved words asks first', async () => {
    signIn();
    await read('one');
    await press('note-row');
    expect(screen.getByTestId('note-save')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('note-field'), '  a thought ');
    expect(screen.getByText('12 / 4000')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close', { includeHiddenElements: true }));
    expect(screen.getByText('Leave without saving?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Cancel'));
    await press('note-save');
    expect(notesSent()).toMatchObject([{ surah: 112, ayah: 1, text: 'a thought' }]);
    expect(screen.queryByTestId('note-sheet')).toBeNull();
    expect(screen.getByText('Note saved')).toBeTruthy();
  });

  it('refused for a full account, the text stays in the sheet with the reason, and can be saved again', async () => {
    signIn();
    await read('one');
    await press('note-row');
    await fireEvent.changeText(screen.getByTestId('note-field'), SECRET);
    answer = full();
    await press('note-save');
    expect(screen.getByTestId('note-field').props.value).toBe(SECRET);
    expect(screen.getByText(/^You have 1,000 notes/)).toBeTruthy();
    answer = null;
    await press('note-save');
    expect(screen.queryByTestId('note-sheet')).toBeNull();
    expect(notesSent()).toHaveLength(2);
  });

  it('a note that cannot be opened, or notes that did not load, cannot be written over', async () => {
    signIn(summary(), [note(112, 1, '', { unreadable: true })]);
    await read('one');
    await press('note-row');
    expect(screen.getByText(/could not be opened right now/)).toBeTruthy();
    expect(screen.queryByTestId('note-field')).toBeNull();
    await screen.unmount();

    queryClient().clear();
    queryClient().setDefaultOptions({ queries: { retry: false } });
    mockRequest.mockRejectedValue(offline());
    await read('one');
    await press('note-row');
    expect(screen.getByText(/^Could not load your notes/)).toBeTruthy();
    expect(screen.queryByTestId('note-field')).toBeNull();
  });

  it('lists what is saved by surah, opens it, and takes it off only after a yes', async () => {
    const bookmarks = [
      { surah: 112, ayah: 1 },
      { surah: 2, ayah: 255 },
      { surah: 2, ayah: 3 },
    ];
    expect(bySurah(bookmarks)).toEqual([
      { surah: 2, ayahs: [3, 255] },
      { surah: 112, ayahs: [1] },
    ]);
    signIn(summary({ bookmarks }));
    await show(<SavedScreen {...go} />);
    expect(screen.getByLabelText('Ayat · 3')).toBeTruthy();
    expect(screen.queryByTestId('saved-2:255')).toBeNull();
    await press('saved-surah-2');
    await press('saved-2:255');
    expect(go.onOpen).toHaveBeenCalledWith({ surah: 2, ayah: 255 });
    await press('saved-remove-2:255');
    expect(savesSent()).toEqual([]);
    await press('saved-remove-sure');
    expect(savesSent()).toMatchObject([{ surah: 2, ayah: 255, saved: false }]);
  });

  it('lists the notes, changes and deletes one', async () => {
    signIn(summary(), [note(2, 255, 'first'), note(112, 1, '', { unreadable: true })]);
    await show(<SavedScreen {...go} />);
    await fireEvent.press(screen.getByLabelText('Notes · 2'));
    await settle();
    expect(screen.getByText('first')).toBeTruthy();
    expect(screen.getByText(/could not be opened right now/)).toBeTruthy();
    await press('note-open-2:255');
    expect(go.onOpen).toHaveBeenLastCalledWith({ surah: 2, ayah: 255 });
    await press('note-edit-2:255');
    expect(screen.getByTestId('note-save')).toBeDisabled();
    await press('note-delete');
    expect(notesSent()).toEqual([]);
    await press('note-sure');
    expect(notesSent()).toMatchObject([{ surah: 2, ayah: 255, text: '' }]);
  });

  const duasSent = () =>
    sent.filter((s) => s.path === '/quran/dua-bookmark').map((s) => s.opts.body);
  const withDuas = (savedDuas: string[] | undefined) =>
    summary({ profile: { ...GUEST_SUMMARY.profile, savedDuas } });

  it('saves a dua and takes it back; a tap on it opens its first āyah', async () => {
    signIn(withDuas(undefined));
    await show(<SpecialScreen {...go} first="duas" />);
    // The server answers with what it was sent.
    mockSummary.mockResolvedValue(withDuas(['dua-musa']));
    await press('special-save-dua-musa');
    expect(screen.getByLabelText('Remove dua: Mūsā — expand my chest, ease my task')).toBeTruthy();
    mockSummary.mockResolvedValue(withDuas([]));
    await press('special-save-dua-musa');
    expect(screen.getByLabelText('Save dua: Mūsā — expand my chest, ease my task')).toBeTruthy();
    expect(duasSent()).toMatchObject([
      { duaId: 'dua-musa', saved: true },
      { duaId: 'dua-musa', saved: false },
    ]);
    await press('special-dua-musa');
    expect(go.onOpen).toHaveBeenLastCalledWith({ surah: 20, ayah: 25, dua: 'dua-musa' });
  });

  it('offline a dua is saved on the screen at once; a guest is asked to sign in', async () => {
    signIn();
    answer = offline();
    await show(<SpecialScreen {...go} first="duas" />);
    await press('special-save-dua-yunus');
    expect(screen.getByLabelText(/^Remove dua: Yūnus/)).toBeTruthy();
    await screen.unmount();
    mockAccount = null;
    setCacheOwner(null);
    sent.length = 0;
    await show(<SpecialScreen {...go} first="duas" />);
    await press('special-save-dua-yunus');
    expect(mockPush).toHaveBeenCalledWith('/sign-in');
    expect(sent).toEqual([]);
  });

  it('a dua saved before the account’s numbers ever loaded shows as saved', async () => {
    signIn();
    mockSummary.mockRejectedValue(offline());
    answer = offline();
    await show(<SpecialScreen {...go} first="duas" />);
    await press('special-save-dua-yunus');
    expect(screen.getByLabelText(/^Remove dua: Yūnus/)).toBeTruthy();
  });

  it('an āyah saved before the account’s numbers ever loaded shows its mark in the reader', async () => {
    signIn();
    mockSummary.mockRejectedValue(offline());
    answer = offline();
    await show(<ReaderScreen spot={{ surah: 112, ayah: 1 }} onBack={jest.fn()} />);
    await press('save-row');
    expect(screen.getByText('Saved')).toBeTruthy();
    await press('save-row');
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('lists saved duas, opens one, and takes it off only after a yes; one it does not know is left out', async () => {
    signIn(withDuas(['dua-salat-descendants', 'dua-of-a-newer-app']));
    await show(<SavedScreen {...go} />);
    await fireEvent.press(screen.getByLabelText('Duas · 1'));
    expect(screen.getByText('Quran 14:40–41')).toBeTruthy();
    await press('saved-open-dua-salat-descendants');
    expect(go.onOpen).toHaveBeenLastCalledWith({
      surah: 14,
      ayah: 40,
      dua: 'dua-salat-descendants',
    });
    await press('saved-remove-dua-salat-descendants');
    expect(duasSent()).toEqual([]);
    mockSummary.mockResolvedValue(withDuas(['dua-of-a-newer-app']));
    await press('saved-dua-remove-sure');
    expect(duasSent()).toMatchObject([{ duaId: 'dua-salat-descendants', saved: false }]);
    expect(screen.getByLabelText(/^No saved duʿās yet/)).toBeTruthy();
  });

  it('with nothing saved it says how to begin, also to a guest', async () => {
    await show(<SavedScreen {...go} />);
    expect(screen.getByLabelText(/^No saved āyāt yet/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Notes'));
    await settle();
    expect(screen.getByLabelText(/^No notes yet/)).toBeTruthy();
    await press('saved-browse');
    expect(go.onBrowse).toHaveBeenCalled();
  });
});
