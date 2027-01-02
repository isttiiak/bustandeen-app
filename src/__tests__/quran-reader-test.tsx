import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render as plainRender,
  screen,
  within,
} from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo } from 'react-native';

import { loadSurah, SURAHS } from '@/content/quran/text';
import { ScrollReader } from '@/features/quran/components/ScrollReader';
import {
  ayahBlocks,
  copyOf,
  lineOf,
  onScreen,
  pageBlocks,
  placeLines,
  splitLastWord,
} from '@/features/quran/logic/readerText';
import { createReadingCount } from '@/features/quran/logic/readingCount';
import { searchSurahs } from '@/features/quran/logic/surahSearch';
import { ReaderScreen } from '@/features/quran/screens/ReaderScreen';
import { SurahListScreen } from '@/features/quran/screens/SurahListScreen';
import {
  clearResume,
  getLastRead,
  getResume,
  saveResume,
  setLastRead,
} from '@/features/quran/place';
import {
  ARABIC_SIZE,
  getArabicSize,
  getReaderView,
  setArabicSize,
  setReaderView,
} from '@/features/quran/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';

// P6-02 and P6-03: the surah list and the reader. The Arabic is always read from the files, never typed here.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useIsFocused: () => true,
}));
jest.mock('@/platform/recitation', () => ({ openSound: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-0001' }));
const mockSummary = jest.fn();
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
jest.mock('@/features/quran/api/summary', () => ({ fetchQuranSummary: () => mockSummary() }));
let mockAccount: string | null = null;
const mockQueued: { path: string; body: unknown }[] = [];
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => mockAccount,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  syncAccount: () => mockAccount,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    enqueue: (op: { path: string; body: unknown }) => (mockQueued.push(op), 'op'),
    replaceKeyed: (op: { path: string; body: unknown }) => (mockQueued.push(op), 'op'),
    flush: async () => undefined,
  }),
}));

const render = (ui: ReactElement) =>
  plainRender(<QueryClientProvider client={queryClient()}>{ui}</QueryClientProvider>);

const numbers = (q: string) => searchSurahs(q).map((s) => s.number);
const setLanguage = (l: 'en' | 'bn') => act(async () => setLang(l));
beforeEach(async () => {
  prefStore.remove(PREF_KEYS.quranLast);
  prefStore.remove(PREF_KEYS.quranPos);
  prefStore.remove(PREF_KEYS.quranView);
  prefStore.remove(PREF_KEYS.quranArabicSize);
  mockAccount = null;
  mockQueued.length = 0;
  setCacheOwner(null);
  queryClient().clear();
  await setLanguage('en');
});

// The cache keeps each answer for a day, on a timer that would keep the test run open.
afterEach(() => queryClient().clear());

describe('the āyah on screen', () => {
  const PAUSE = /[\u06D6-\u06DC]/;

  it('is the āyah of the file, for all 6,236: only the space before a pause mark no longer breaks', () => {
    let held = 0;
    for (const { number } of SURAHS) {
      for (const ayah of loadSurah(number).ayahs) {
        const shown = onScreen(ayah);
        expect(shown).toHaveLength(ayah.length);
        for (let i = 0; i < ayah.length; i++) {
          if (shown[i] === ayah[i]) continue;
          held += 1;
          expect([ayah[i], shown[i]]).toEqual([' ', '\u00A0']);
          expect(ayah[i + 1]).toMatch(PAUSE);
        }
        expect(shown).not.toMatch(/ [\u06D6-\u06DC]/);
        expect(splitLastWord(shown).join('')).toBe(shown);
      }
    }
    expect(held).toBe(4364);
  });

  it('is copied exactly as the file has it, with its reference', () => {
    for (const { number } of SURAHS) {
      loadSurah(number).ayahs.forEach((text, i) => {
        const copied = copyOf({ surah: number, ayah: i + 1 }, 'Name');
        expect(copied).toBe(`${text}\n(Name ${number}:${i + 1})`);
      });
    }
  });

  it.each([
    ['List', ayahBlocks],
    ['Page', pageBlocks],
  ])('the %s view holds every āyah once, in order', (_name, blocksOf) => {
    for (const { number, ayahs } of SURAHS) {
      const shown = blocksOf(number).flatMap(({ from, to }) =>
        Array.from({ length: to - from + 1 }, (_, i) => from + i)
      );
      expect(shown).toEqual(Array.from({ length: ayahs }, (_, i) => i + 1));
    }
  });
});

describe('which āyah is on which line', () => {
  // Three āyāt of 4, 2 and 6 characters; each adds a space, its number and a space: 7, 5 and 9.
  const ayahs = ['aaaa', 'bb', 'cccccc'];
  const cut = (...lengths: number[]) => lengths.map((n, i) => ({ text: 'x'.repeat(n), y: i * 50 }));

  it('follows the lines the phone drew', () => {
    const placed = placeLines(ayahs, 10, cut(5, 6, 4, 6));
    expect(placed?.map((l) => l.ayah)).toEqual([10, 11, 12, 12]);
    expect(lineOf(placed ?? [], 10)?.y).toBe(0);
    expect(lineOf(placed ?? [], 11)?.y).toBe(50);
    expect(lineOf(placed ?? [], 12)?.y).toBe(100);
  });

  it('an āyah that ends with its line does not pull the next one up', () => {
    expect(placeLines(ayahs, 1, cut(7, 5, 9))?.map((l) => l.ayah)).toEqual([1, 2, 3]);
  });

  it('gives up rather than guess when the lines do not add up', () => {
    expect(placeLines(ayahs, 1, cut(5, 6))).toBeNull();
    expect(placeLines(ayahs, 1, cut(5, 6, 4, 5))).not.toBeNull();
  });
});

describe('view and size (web quranPrefs.ts)', () => {
  it('start as on the website: one āyah, 30 px, 22 to 52', () => {
    expect(getReaderView()).toBe('one');
    expect(ARABIC_SIZE).toMatchObject({ min: 22, max: 52, def: 30 });
    expect(getArabicSize()).toBe(30);
  });

  it('are kept under the website’s keys, and a wrong value falls back', () => {
    setReaderView('page');
    setArabicSize(80);
    expect(prefStore.getString('bustandeen_quran_view')).toBe('page');
    expect(prefStore.getString('bustandeen_qfs_arabic')).toBe('52');
    prefStore.setString('bustandeen_quran_view', 'scroll');
    prefStore.setString('bustandeen_qfs_arabic', '12');
    expect(getReaderView()).toBe('one');
    expect(getArabicSize()).toBe(30);
  });
});

describe('where the person stopped (web quranLastRead.ts, quranReaderResume.ts)', () => {
  it('is kept in the website’s form, and a place that does not exist is refused', () => {
    expect(getLastRead()).toBeNull();
    setLastRead({ surah: 36, ayah: 5 });
    expect(prefStore.getString('bustandeen_quran_last')).toBe('{"surah":36,"ayah":5}');
    expect(getLastRead()).toEqual({ surah: 36, ayah: 5 });
    for (const bad of [
      '{"surah":200,"ayah":1}',
      '{"surah":1,"ayah":8}',
      '{"surah":2,"ayah":0}',
      '{"surah":2,"ayah":1.5}',
      '{"surah":"2","ayah":5}',
      'null',
      '[]',
      'x',
    ]) {
      prefStore.setString('bustandeen_quran_last', bad);
      expect(getLastRead()).toBeNull();
    }
  });

  it('in each surah: only that surah’s, and nothing at its first āyah', () => {
    saveResume({ surah: 2, ayah: 255 });
    saveResume({ surah: 18, ayah: 1 });
    expect(prefStore.getString('bustandeen_reader_pos')).toBe('{"2":255,"18":1}');
    expect([getResume(2), getResume(18), getResume(3)]).toEqual([255, null, null]);
    clearResume(2);
    expect(getResume(2)).toBeNull();
    prefStore.setString('bustandeen_reader_pos', '{"1":9,"2":"x"}');
    expect([getResume(1), getResume(2)]).toEqual([null, null]);
    prefStore.setString('bustandeen_reader_pos', 'x');
    expect(getResume(2)).toBeNull();
  });
});

describe('surah search', () => {
  it('finds by English name, meaning and number, as the website does', () => {
    expect(numbers('')).toHaveLength(114);
    expect(numbers('kahf')).toEqual([18]);
    expect(numbers('The Cow')).toEqual([2]);
    expect(numbers(' 36 ')).toEqual([36]);
    expect(numbers('zzz')).toEqual([]);
  });

  it('finds by Bangla name and Bangla digits', () => {
    expect(numbers(SURAHS[17].nameBn)).toEqual([18]);
    expect(numbers('৩৬')).toEqual([36]);
  });
});

describe('the screens', () => {
  it('lists surahs and juz, and opens where a juz begins', async () => {
    const open = jest.fn();
    await render(<SurahListScreen onBack={jest.fn()} onOpen={open} />);
    await fireEvent.press(screen.getByTestId('surah-1'));
    expect(open).toHaveBeenLastCalledWith({ surah: 1 });
    await fireEvent.changeText(screen.getByTestId('surah-search'), 'zzz');
    expect(screen.getByText('No surahs match your search')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Juz'));
    await fireEvent.press(screen.getByTestId('juz-2'));
    expect(open).toHaveBeenLastCalledWith({ surah: 2, ayah: 142 });
    expect(screen.getByTestId('tanzil-credit')).toBeTruthy();
  });

  it('names surahs in Bangla, without an English meaning', async () => {
    await setLanguage('bn');
    await render(<SurahListScreen onBack={jest.fn()} onOpen={jest.fn()} />);
    expect(screen.getByTestId('surah-1').props.accessibilityLabel).toContain(SURAHS[0].nameBn);
    expect(screen.queryByText(/The Opening/)).toBeNull();
  });

  const reader = async (
    surah: number,
    ayah: number | undefined = 1,
    view: 'one' | 'list' | 'page' = 'list'
  ) => {
    setReaderView(view);
    const back = jest.fn();
    await render(<ReaderScreen spot={{ surah, ayah }} onBack={back} />);
    return back;
  };
  const place = () => screen.getByTestId('reader-place').props.accessibilityLabel as string;
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));

  it('shows the basmala apart from āyah 1, and none for al-Fātiḥah and at-Tawbah', async () => {
    const basmala = loadSurah(2).bismillah ?? '';
    for (const view of ['one', 'list'] as const) {
      await reader(112, 1, view);
      expect(screen.getByText(loadSurah(112).bismillah ?? '-')).toBeTruthy();
      await screen.unmount();
      await reader(9, 1, view);
      expect(screen.queryByText(basmala)).toBeNull();
      await screen.unmount();
    }
    await reader(1);
    expect(screen.queryByText(basmala)).toBeNull();
  });

  it('one āyah: goes on, back, into the next surah, and finishes after the last', async () => {
    const back = await reader(113, 4, 'one');
    expect(screen.getByTestId('one-ayah-text')).toHaveTextContent(
      onScreen(loadSurah(113).ayahs[3])
    );
    await press('prev-ayah');
    expect(place()).toContain('3 of 5');
    await press('next-ayah');
    await press('next-ayah');
    expect(screen.getByTestId('prev-surah')).toBeTruthy();
    await press('next-ayah');
    expect(place()).toContain('An-Naas, 1 of 6, Juz 30');
    for (let i = 0; i < 5; i++) await press('next-ayah');
    expect(back).not.toHaveBeenCalled();
    await press('next-ayah');
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('list: goes to the next surah, and the last one ends with Finish', async () => {
    const back = await reader(113);
    await press('next-surah');
    expect(place()).toContain('An-Naas');
    expect(screen.queryByTestId('next-surah')).toBeNull();
    expect(screen.getByTestId('prev-surah')).toBeTruthy();
    await press('finish');
    expect(back).toHaveBeenCalled();
  });

  it('has no copy button for now; a picked āyah of the page opens its bar and closes it', async () => {
    await reader(112, 1, 'one');
    expect(screen.queryByTestId('copy-row')).toBeNull();
    // The buttons stand with Previous and Next, outside the text.
    expect(within(screen.getByTestId('one-ayah-bar')).getByTestId('tafsir-row')).toBeTruthy();
    expect(within(screen.getByTestId('one-ayah')).queryByTestId('tafsir-row')).toBeNull();
    await screen.unmount();
    await reader(112, 1, 'page');
    expect(screen.queryByTestId('picked-bar')).toBeNull();
    await press('page-ayah-112:1');
    expect(screen.getByTestId('picked-bar')).toBeTruthy();
    await press('page-ayah-112:1');
    expect(screen.queryByTestId('picked-bar')).toBeNull();
  });

  it('jumps to an āyah by its number, in Bangla digits too, and refuses one it does not have', async () => {
    await reader(2, 1, 'one');
    await press('reader-place');
    for (const wrong of ['287', '0', 'x']) {
      await fireEvent.changeText(screen.getByTestId('jump-field'), wrong);
      await press('jump-go');
      expect(place()).toContain('1 of 286');
    }
    await fireEvent.changeText(screen.getByTestId('jump-field'), '২৫৫');
    await press('jump-go');
    expect(place()).toContain('255 of 286, Juz 3');
  });

  it('keeps the place when the view changes', async () => {
    await reader(2, 255, 'one');
    await act(async () => setReaderView('page'));
    expect(place()).toContain('255 of 286');
    await act(async () => setReaderView('one'));
    expect(place()).toContain('255 of 286');
  });

  it('list: opened far down a surah, the rows above have no buttons until the view is there', async () => {
    jest.useFakeTimers();
    try {
      await reader(2, 255, 'list');
      const hidden = { includeHiddenElements: true };
      const bare = () => screen.queryAllByTestId(/^bare-2:/, hidden).length;
      const buttons = () => screen.queryAllByTestId(/^save-2:/, hidden).map((b) => b.props.testID);
      // Every row up to the āyah is there, so that no height is guessed.
      expect(bare()).toBe(254);
      expect(buttons()).toEqual([255, 256, 257, 258, 259, 260].map((n) => `save-2:${n}`));
      expect(place()).toContain('255 of 286');
      // Nothing is measured in a test: the view stops looking after `LAND_MS`. The list still has its old rows then: only
      // those that may be on the screen get their buttons.
      await act(async () => jest.advanceTimersByTime(5000));
      expect(buttons()[0]).toBe('save-2:247');
      expect(bare()).toBe(246);
      // Later every row that is still there has them.
      await act(async () => jest.advanceTimersByTime(500));
      expect(bare()).toBe(0);
      expect(buttons()).toContain('save-2:255');
      expect(place()).toContain('255 of 286');
    } finally {
      jest.useRealTimers();
    }
  });

  it('page: the rows stay as they were opened while the place moves on into the next surah', async () => {
    const count = createReadingCount({
      owner: null,
      account: () => null,
      today: () => '2026-12-25',
      now: () => Date.now(),
      newId: () => 'session-0001',
      readAyat: jest.fn(),
      saveSession: jest.fn(),
      onGoal: jest.fn(),
    });
    const view = (surah: number) => (
      <ScrollReader
        view="page"
        start={{ surah, ayah: 1 }}
        size={30}
        perAyah={false}
        meaningSize={15}
        editions={[]}
        marks={{ signedIn: false, save: jest.fn(), isSaved: () => false, isNoted: () => false }}
        onNote={jest.fn()}
        onTafsir={jest.fn()}
        onShare={jest.fn()}
        count={count}
        paused
        onRead={jest.fn()}
        onPlace={jest.fn()}
        onSurah={jest.fn()}
        recitation={{ reciting: null, onRecite: jest.fn(), toggle: jest.fn(), stop: jest.fn() }}
        onFinish={jest.fn()}
      />
    );
    const { rerender } = await plainRender(view(112));
    await rerender(view(114));
    const rows = screen.getByTestId('reader-list').props.data as { key: string }[];
    expect(rows.map((b) => b.key)).toEqual(['112:1', '113:1', '114:1']);
  });

  /** From the surah list: no āyah was chosen. */
  const fromList = async (surah: number, view: 'one' | 'list' | 'page' = 'one') => {
    setReaderView(view);
    await render(<ReaderScreen spot={{ surah }} onBack={jest.fn()} />);
  };

  it('keeps the place when the reading moves, not when a surah is only opened', async () => {
    await reader(2, 142, 'one');
    expect(getLastRead()).toBeNull();
    await press('next-ayah');
    expect(getLastRead()).toEqual({ surah: 2, ayah: 143 });
    expect(getResume(2)).toBe(143);
  });

  it('asks "Continue reading?" from the list, and goes there', async () => {
    saveResume({ surah: 2, ayah: 255 });
    await fromList(2);
    expect(screen.getByText(/^You left Al-Baqara at āyah 255\. Pick up from there/)).toBeTruthy();
    await press('continue-reading');
    expect(screen.queryByTestId('continue-reading')).toBeNull();
    expect(place()).toContain('255 of 286');
  });

  it('starts over when asked to, and then has nothing to ask', async () => {
    saveResume({ surah: 2, ayah: 255 });
    await fromList(2);
    await press('start-over');
    expect(place()).toContain('1 of 286');
    expect(getResume(2)).toBeNull();
    await screen.unmount();
    await fromList(2);
    expect(screen.queryByTestId('continue-reading')).toBeNull();
  });

  it('does not ask when an āyah was chosen, as from the juz list', async () => {
    saveResume({ surah: 2, ayah: 255 });
    await reader(2, 142, 'one');
    expect(screen.queryByTestId('continue-reading')).toBeNull();
  });

  it('a surah left from its end has no place, and the next one offers its own', async () => {
    saveResume({ surah: 113, ayah: 3 });
    await reader(112, 4, 'one');
    await press('prev-ayah');
    await press('next-ayah');
    expect(getResume(112)).toBe(4);
    await press('next-ayah');
    expect(getResume(112)).toBeNull();
    expect(getLastRead()).toEqual({ surah: 112, ayah: 4 });
    await press('continue-reading');
    expect(place()).toContain('Al-Falaq, 3 of 5');
  });

  it('finishing the last surah leaves no place in it', async () => {
    await reader(114, 5, 'one');
    await press('next-ayah');
    expect(getResume(114)).toBe(6);
    await press('next-ayah');
    expect(getResume(114)).toBeNull();
  });

  describe('signed in', () => {
    const account = (readerPos: Record<string, number>) => ({
      profile: { readerPos },
      bookmarks: [],
    });
    const settle = (ms = 20) => act(async () => void (await new Promise((d) => setTimeout(d, ms))));
    beforeEach(() => {
      mockAccount = 'a';
      setCacheOwner('a');
      mockSummary.mockReset().mockResolvedValue(account({ '2': 100 }));
    });

    it('asks with the place from another device, not the older one on this phone', async () => {
      saveResume({ surah: 2, ayah: 20 });
      await fromList(2);
      await settle();
      expect(screen.getByText(/at āyah 100\./)).toBeTruthy();
    });

    it('uses this phone’s place when the account has none, or does not answer in time', async () => {
      saveResume({ surah: 18, ayah: 20 });
      mockSummary.mockReturnValue(new Promise(() => undefined));
      await fromList(18);
      await settle();
      expect(screen.queryByTestId('continue-reading')).toBeNull();
      await settle(1600);
      expect(screen.getByText(/at āyah 20\./)).toBeTruthy();
    });

    it('does not ask once the person has begun to read', async () => {
      let answer: (v: unknown) => void = () => undefined;
      mockSummary.mockReturnValue(new Promise((d) => (answer = d)));
      await fromList(2);
      await press('next-ayah');
      await act(async () => answer(account({ '2': 100 })));
      await settle();
      expect(screen.queryByTestId('continue-reading')).toBeNull();
      expect(place()).toContain('2 of 286');
    });

    const queued = () => mockQueued.map((q) => [q.path, q.body]);
    const at = { timezoneOffset: expect.any(Number) };

    it('queues the place, what was read, and the end of the place when the surah is left', async () => {
      await reader(112, 3, 'one');
      await press('next-ayah');
      await press('next-ayah');
      await settle();
      expect(queued()).toEqual([
        ['/quran/resume', { surah: 112, ayah: 4, reach: [3, 4], ...at }],
        [
          '/quran/read-ayat',
          expect.objectContaining({
            surah: 112,
            ayat: [3, 4],
            track: 'read',
            completedSurah: true,
          }),
        ],
        ['/quran/resume', { surah: 112, ayah: 0, ...at }],
      ]);
    });

    it('counts today with what is not sent yet, and shows the goal', async () => {
      mockSummary.mockResolvedValue({
        profile: { readerPos: {}, dailyGoalAyat: 5 },
        todayAyat: 3,
        bookmarks: [],
      });
      await reader(2, 10, 'one');
      await settle();
      await press('next-ayah');
      await press('next-ayah');
      expect(screen.getByTestId('reading-today').props.accessibilityLabel).toBe(
        '5 āyāt today, 5 goal'
      );
      expect(screen.queryByTestId('reading-guest')).toBeNull();
    });

    it('goes on with the reading of the account when opened at its place', async () => {
      mockSummary.mockResolvedValue({
        profile: { readerPos: { '2': 100 }, readerReach: { '2': [1, 103] } },
        bookmarks: [],
      });
      await reader(2, 100, 'one');
      await settle();
      for (let i = 0; i < 4; i++) await press('next-ayah');
      await screen.unmount();
      await settle();
      const reads = mockQueued.filter((q) => q.path === '/quran/read-ayat');
      expect(reads.map((q) => (q.body as { ayat: number[] }).ayat)).toEqual([[103]]);
    });
  });

  it('a guest is told that nothing is counted, and nothing is sent', async () => {
    await reader(112, 1, 'one');
    expect(screen.getByText('Sign in to count your reading.')).toBeTruthy();
    expect(screen.queryByTestId('reading-today')).toBeNull();
    await press('next-ayah');
    await press('reading-guest');
    expect(mockPush).toHaveBeenCalledWith('/sign-in');
    expect(mockQueued).toEqual([]);
  });

  it('with a screen reader on, the Page view has each āyah by itself', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    await reader(112, 1, 'page');
    const { ayahs } = loadSurah(112);
    expect(await screen.findByLabelText(`${ayahs[0]} 1`)).toBeTruthy();
    expect(screen.getByLabelText(`${ayahs[3]} 4`)).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('says so when a surah does not exist, and stays inside it when the āyah does not', async () => {
    await reader(115);
    expect(screen.getByText('This surah could not be opened')).toBeTruthy();
    await screen.unmount();
    await reader(112, 99, 'one');
    expect(place()).toContain('4 of 4');
  });

  it('names the source in the reader’s options, for a page without an end', async () => {
    await reader(2, 1, 'page');
    const before = screen.queryAllByTestId('tanzil-credit').length;
    await press('reader-options');
    expect(screen.getAllByTestId('tanzil-credit')).toHaveLength(before + 1);
  });
});
