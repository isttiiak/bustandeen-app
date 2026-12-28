import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render as plainRender,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Linking } from 'react-native';

import { QURAN_DUAS } from '@/content/quran/special';
import { fetchTafsir, fetchTafsirEditions, fetchTransliteration } from '@/features/quran/api/texts';
import { TafsirSheet } from '@/features/quran/components/TafsirSheet';
import { editionToOpen } from '@/features/quran/hooks/useTexts';
import { ReaderScreen } from '@/features/quran/screens/ReaderScreen';
import { getTranslit, setReaderView, setTranslit } from '@/features/quran/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError, httpError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';

// P6-13: tafsir, transliteration and the story of a dua in the reader. Every tafsir and transliteration text here is made up.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn() };
  return { useRouter: () => router, useIsFocused: () => true };
});
jest.mock('@/platform/recitation', () => ({ openSound: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-0001' }));
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
jest.mock('@/features/quran/api/summary', () => ({ fetchQuranSummary: async () => null }));
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => null,
  syncAccount: () => null,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    flush: async () => undefined,
  }),
}));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({ api: { request: (...a: unknown[]) => mockRequest(...a) } }));

const EDITIONS = [
  { id: 1, name: 'Edition One', author: 'Author One', language: 'en' },
  { id: 2, name: 'Edition Two', author: 'Author Two', language: 'en' },
  { id: 3, name: 'Edition Three', author: 'Author Three', language: 'bn' },
];
type Query = { surah: number; ayah: number; editionId: number };
const tafsirOf = ({ surah, ayah, editionId }: Query, rest: object = {}) => ({
  ok: true,
  text: `Made-up heading\n\nMade-up text ${editionId} for ${surah}:${ayah}.`,
  headings: [0],
  verses: [`${surah}:${ayah}`],
  available: true,
  cut: false,
  url: `https://quran.com/${surah}:${ayah}/tafsirs/made-up`,
  ...rest,
});
const lines = (n: number) => Array.from({ length: n }, (_, i) => `made-up line ${i + 1}`);

/** What the server says; a test changes one of them. */
let editions: () => unknown;
let tafsir: (q: Query) => unknown;
let translit: (q: Query) => unknown;
const asked = (path: string) => mockRequest.mock.calls.filter(([p]) => p === path);

beforeEach(async () => {
  for (const key of [
    PREF_KEYS.quranTafsirEdition,
    PREF_KEYS.quranTafsirSize,
    PREF_KEYS.quranTranslit,
    PREF_KEYS.quranView,
  ])
    prefStore.remove(key);
  editions = () => ({ ok: true, editions: EDITIONS });
  tafsir = tafsirOf;
  translit = () => ({ ok: true, ayat: lines(4) });
  mockRequest.mockReset().mockImplementation(async (path: string, o?: { query: Query }) => {
    if (path === '/quran/tafsir/editions') return editions();
    if (path === '/quran/tafsir') return tafsir(o!.query);
    if (path === '/quran/transliteration') return translit(o!.query);
    throw new Error(`not expected: ${path}`);
  });
  setCacheOwner(null);
  await act(async () => setLang('en'));
});
afterEach(() => queryClient().clear());

const offline = () => {
  throw new ApiError({ kind: 'network' });
};
const unavailable = (error: string) => () => {
  throw httpError(503, { ok: false, error }, null);
};
const pause = () => act(async () => void (await new Promise((d) => setTimeout(d, 30))));
const settle = async () => {
  await pause();
  // A busy machine needs longer than a fixed pause: the editions are read first, then the text. Quiet twice in a row
  // means nothing follows; a question that never ends is not waited for.
  for (let i = 0, quiet = 0; i < 40 && quiet < 2; i++) {
    quiet = queryClient().isFetching() ? 0 : quiet + 1;
    await pause();
  }
};
const show = async (ui: ReactElement, wait = settle) => {
  await plainRender(<QueryClientProvider client={queryClient()}>{ui}</QueryClientProvider>);
  await wait();
};
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
const time = { study: jest.fn(), touch: jest.fn() };
const sheet = (surah = 112, ayah = 2) =>
  show(<TafsirSheet spot={{ surah, ayah }} time={time} onClose={jest.fn()} />);
// A short pause only: one test looks at the page while a question still hangs.
const read = (surah: number, ayah: number, dua?: string) =>
  show(<ReaderScreen spot={{ surah, ayah, ...(dua ? { dua } : {}) }} onBack={jest.fn()} />, pause);

describe('what the server says', () => {
  it('no account goes with a question', async () => {
    await fetchTafsirEditions();
    await fetchTafsir(112, 2, 1);
    await fetchTransliteration(112);
    expect(mockRequest.mock.calls.map(([, o]) => o.auth)).toEqual(['none', 'none', 'none']);
  });

  it('an edition it does not describe fully is left out; none at all is an error', async () => {
    editions = () => ({ editions: [{ id: 9, name: 'No author', language: 'en' }, EDITIONS[0]] });
    expect(await fetchTafsirEditions()).toEqual([EDITIONS[0]]);
    editions = () => ({ editions: [] });
    await expect(fetchTafsirEditions()).rejects.toThrow(ApiError);
  });

  it('a text for several āyāt says which; a link that is not quran.com’s is not followed', async () => {
    tafsir = (q) =>
      tafsirOf(q, { verses: ['18:1', '18:2', '18:3'], url: 'https://example.com/18:2' });
    expect(await fetchTafsir(18, 2, 1)).toMatchObject({
      covers: { from: 1, to: 3 },
      url: 'https://quran.com/18:2',
    });
    tafsir = () => ({ ok: true });
    await expect(fetchTafsir(18, 2, 1)).rejects.toThrow(ApiError);
  });

  it('a transliteration with a line too few, too many or empty is refused', async () => {
    expect(await fetchTransliteration(112)).toEqual(lines(4));
    for (const ayat of [lines(3), lines(5), ['a', 'b', ' ', 'd'], undefined]) {
      translit = () => ({ ayat });
      await expect(fetchTransliteration(112)).rejects.toThrow(ApiError);
    }
  });
});

describe('the edition that opens', () => {
  const list = EDITIONS as Parameters<typeof editionToOpen>[0];
  it('is the chosen one, else the first in the app’s language, else the first', () => {
    expect(editionToOpen(list, 2, 'bn')?.id).toBe(2);
    expect(editionToOpen(list, null, 'bn')?.id).toBe(3);
    expect(editionToOpen(list, 99, 'en')?.id).toBe(1);
    expect(editionToOpen(list.slice(0, 2), 3, 'bn')?.id).toBe(1);
    expect(editionToOpen([], 1, 'en')).toBeUndefined();
  });
});

describe('the tafsir sheet', () => {
  it('shows the text with its edition, author and source, and counts the time as its own', async () => {
    const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await sheet();
    expect(screen.getByText('Edition One')).toBeTruthy();
    expect(screen.getByText('Author One · Quran Foundation (Quran.com)')).toBeTruthy();
    expect(screen.getByText('Made-up text 1 for 112:2.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Made-up heading' })).toBeTruthy();
    expect(screen.queryByTestId('tafsir-covers')).toBeNull();
    await press('tafsir-source');
    expect(opened).toHaveBeenCalledWith('https://quran.com/112:2/tafsirs/made-up');
    expect(time.study).toHaveBeenLastCalledWith({
      surah: 112,
      ayah: 2,
      text: { edition: 1, chars: tafsirOf({ surah: 112, ayah: 2, editionId: 1 }).text.length },
    });
    await screen.unmount();
    expect(time.study).toHaveBeenLastCalledWith(null);
  });

  it('another edition is opened and remembered', async () => {
    await sheet();
    await press('tafsir-edition');
    await press('tafsir-edition-3');
    expect(screen.getByText('Made-up text 3 for 112:2.')).toBeTruthy();
    expect(screen.getByText('Author Three · Quran Foundation (Quran.com)')).toBeTruthy();
    expect(prefStore.getString(PREF_KEYS.quranTafsirEdition)).toBe('3');
  });

  it('says when a text is cut, and which āyāt it explains', async () => {
    tafsir = (q) => tafsirOf(q, { cut: true, verses: ['18:1', '18:5'] });
    await sheet(18, 2);
    expect(screen.getByText('This text explains āyāt 1 to 5.')).toBeTruthy();
    expect(screen.getByText(/^This is not the whole text/)).toBeTruthy();
  });

  it('an edition without a text for this āyah says so, and no tafsir time is counted', async () => {
    tafsir = (q) => tafsirOf(q, { text: '', available: false });
    await sheet();
    expect(screen.getByTestId('tafsir-none')).toBeTruthy();
    expect(screen.getByTestId('tafsir-source')).toBeTruthy();
    expect(time.study).toHaveBeenLastCalledWith({ surah: 112, ayah: 2 });
  });

  it('offline it says a connection is needed, and "Try again" brings the text', async () => {
    editions = offline;
    await sheet();
    expect(screen.getByText('You need an internet connection to read tafsir.')).toBeTruthy();
    editions = () => ({ editions: EDITIONS });
    await press('tafsir-again');
    expect(screen.getByText('Made-up text 1 for 112:2.')).toBeTruthy();
  });

  it.each([
    ['en', 'The tafsir could not be loaded.', 1],
    ['bn', 'তাফসীর লোড করা যায়নি।', 3],
  ] as const)('not available for now (503), it says so calmly in %s', async (lang, words, id) => {
    await act(async () => setLang(lang));
    tafsir = unavailable('tafsir_unavailable');
    await sheet();
    expect(screen.getByText(words)).toBeTruthy();
    expect(asked('/quran/tafsir')).toHaveLength(1);
    tafsir = tafsirOf;
    await press('tafsir-again');
    expect(screen.getByText(`Made-up text ${id} for 112:2.`)).toBeTruthy();
  });

  it.each(['one', 'list', 'page'] as const)('opens from the %s view', async (view) => {
    setReaderView(view);
    await read(112, 1);
    if (view === 'page') await press('page-ayah-112:1');
    await press(view === 'list' ? 'tafsir-112:1' : 'tafsir-row');
    expect(screen.getByText('Made-up text 1 for 112:1.')).toBeTruthy();
  });
});

describe('the transliteration', () => {
  it('is off, and not even asked for, until it is turned on', async () => {
    await read(112, 1);
    expect(asked('/quran/transliteration')).toEqual([]);
    await act(async () => setTranslit(true));
    await settle();
    expect(screen.getByText('made-up line 1')).toBeTruthy();
    expect(screen.queryByText('made-up line 2')).toBeNull();
  });

  it('stands under each āyah of the list, and is not asked for in Page', async () => {
    setTranslit(true);
    setReaderView('page');
    await read(112, 1);
    expect(asked('/quran/transliteration')).toEqual([]);
    await screen.unmount();
    setReaderView('list');
    await read(112, 1);
    lines(4).forEach((l) => expect(screen.getByText(l)).toBeTruthy());
  });

  it('coming late, it goes into the list that is there, which is not laid out anew', async () => {
    setTranslit(true);
    setReaderView('list');
    let come = (_: unknown) => undefined as void;
    translit = () => new Promise((r) => (come = r));
    await read(112, 1);
    // The text waits a moment for it, then goes on without.
    expect(screen.getByTestId('reader-waiting')).toBeTruthy();
    await act(async () => void (await new Promise((d) => setTimeout(d, 1600))));
    const before = screen.getByTestId('reader-list');
    expect(screen.queryByText('made-up line 1')).toBeNull();
    await act(async () => come({ ayat: lines(4) }));
    // However long a busy machine takes to show it: a fixed wait failed in CI.
    await waitFor(() => lines(4).forEach((l) => expect(screen.getByText(l)).toBeTruthy()), {
      timeout: 4000,
    });
    expect(screen.getByTestId('reader-list')).toBe(before);
  });

  it('without it the āyah is there all the same, with the reason', async () => {
    setTranslit(true);
    translit = unavailable('transliteration_unavailable');
    await read(112, 1);
    expect(screen.getByTestId('one-ayah-text')).toBeTruthy();
    expect(screen.getByText('The transliteration could not be loaded.')).toBeTruthy();
  });

  it('is offered in development builds only, whatever the account chose on the website', () => {
    setTranslit(true);
    expect(getTranslit()).toBe(true);
    const dev = global as unknown as { __DEV__: boolean };
    dev.__DEV__ = false;
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- the store of a release build
        const store = require('@/features/quran/store') as typeof import('@/features/quran/store');
        store.setTranslit(true);
        expect(store.TRANSLIT_OFFERED).toBe(false);
        expect(store.getTranslit()).toBe(false);
      });
    } finally {
      dev.__DEV__ = true;
    }
  });
});

describe('the story of a dua', () => {
  const dua = QURAN_DUAS.find((d) => d.id === 'dua-musa')!;

  it('every dua has one in both languages, with its reference', () => {
    for (const d of QURAN_DUAS) {
      expect(d.story.en && d.story.bn && d.ref.text).toBeTruthy();
      expect(d.ref.url).toMatch(/^https:\/\/(quran|sunnah)\.com\//);
    }
  });

  it('stands on its own āyāt, closed until it is asked for', async () => {
    await read(dua.surah, dua.from, dua.id);
    expect(screen.queryByText(dua.story.en)).toBeNull();
    await press('dua-story-open');
    expect(screen.getByText(dua.story.en)).toBeTruthy();
    for (let ayah = dua.from; ayah <= dua.to; ayah++) await press('next-ayah');
    expect(screen.queryByTestId('dua-story')).toBeNull();
  });

  it('in the list it stands once, under the last of them', async () => {
    setReaderView('list');
    await read(dua.surah, dua.from, dua.id);
    expect(screen.getAllByTestId('dua-story')).toHaveLength(1);
  });

  it('is not there when the āyah was opened another way, or the dua is not known', async () => {
    await read(dua.surah, dua.from);
    expect(screen.queryByTestId('dua-story')).toBeNull();
    await screen.unmount();
    await read(dua.surah, dua.from, 'dua-of-a-newer-app');
    expect(screen.queryByTestId('dua-story')).toBeNull();
  });
});
