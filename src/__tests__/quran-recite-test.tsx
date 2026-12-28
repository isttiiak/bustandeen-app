import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  setAutoNext,
  setAutoPlay,
  setAyahReciter,
  setReciter,
  setSpeed,
} from '@/features/quran/listenPrefs';
import { stretchOf } from '@/features/quran/logic/ayahRecitation';
import { ReaderScreen } from '@/features/quran/screens/ReaderScreen';
import { setReaderView, type ReaderView } from '@/features/quran/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import type { OpenSound } from '@/platform/recitation';

// P6-16: reciting in the reader (web `useAyahPlayer`, `useReaderAudio`, `useScrollAudio`).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
let mockFocused = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-1' }));
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
jest.mock('@/features/quran/api/summary', () => ({ fetchQuranSummary: async () => ({}) }));
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => null,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  syncAccount: () => null,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    enqueue: () => 'op',
    replaceKeyed: () => 'op',
    flush: async () => undefined,
  }),
}));
const mockShow = jest.fn();
jest.mock('@/ui/Overlays', () => ({
  ...jest.requireActual('@/ui/Overlays'),
  useToast: () => ({ show: mockShow }),
}));

const mockRecitation = jest.fn();
jest.mock('@/features/quran/api/recitation', () => ({
  recitationOf: (...a: unknown[]) => mockRecitation(...a),
}));
/** Every recording that was opened, the newest last. */
const mockOpened: (OpenSound & { did: string[] })[] = [];
jest.mock('@/platform/recitation', () => ({
  openSound: async (s: OpenSound) => {
    const did: string[] = [];
    mockOpened.push({ ...s, did });
    return {
      play: () => did.push('play'),
      pause: () => did.push('pause'),
      seek: (at: number) => did.push(`seek ${at}`),
      setSpeed: (x: number) => did.push(`speed ${x}`),
      close: () => did.push('close'),
    };
  },
}));

/** Ten seconds an āyah, with a pause of 0.4 s before the next. */
const TIMES = Array.from({ length: 7 }, (_, i) => [i + 1, i * 10_000 + 400, (i + 1) * 10_000]);
const now = () => mockOpened[mockOpened.length - 1]!;
const at = (sec: number, more: object = {}) =>
  act(async () =>
    now().onSound({
      playing: true,
      buffering: false,
      at: sec,
      duration: 70,
      ended: false,
      ...more,
    })
  );
const press = (id: string) => act(async () => void (await fireEvent.press(screen.getByTestId(id))));
const place = () => screen.getByTestId('reader-place').props.accessibilityLabel as string;

async function open(view: ReaderView, ayah = 1) {
  setReaderView(view);
  const ui = () => (
    <QueryClientProvider client={queryClient()}>
      <ReaderScreen spot={{ surah: 1, ayah }} onBack={jest.fn()} />
    </QueryClientProvider>
  );
  const view_ = await render(ui());
  return { ...view_, again: () => act(async () => void (await view_.rerender(ui()))) };
}

beforeEach(async () => {
  mockOpened.length = 0;
  mockShow.mockClear();
  mockFocused = true;
  mockRecitation.mockReset().mockResolvedValue({ url: 'https://x/1.mp3', ayat: TIMES });
  const keys = ['quranAutoPlay', 'quranAutoNext', 'quranAyahReciter', 'quranReciter', 'quranSpeed'];
  for (const k of keys) prefStore.remove(PREF_KEYS[k as keyof typeof PREF_KEYS]);
  prefStore.remove(PREF_KEYS.quranPos);
  setCacheOwner(null);
  await act(async () => setLang('en'));
});
afterEach(() => queryClient().clear());

describe('where an āyah is in the recording', () => {
  it('ends in the middle of the pause after it, and the last one with the recording', () => {
    const times = TIMES as [number, number, number][];
    expect(stretchOf(times, { surah: 1, ayah: 2 })).toEqual({ from: 10.4, to: 20.2 });
    expect(stretchOf(times, { surah: 1, ayah: 7 })).toEqual({ from: 60.4, to: Infinity });
  });
  it('is unknown without its time, or when the times stop before the surah does', () => {
    expect(stretchOf([], { surah: 1, ayah: 1 })).toBeNull();
    expect(stretchOf([[1, 0, 5]], { surah: 1, ayah: 1 })).toBeNull();
  });
});

describe('One āyah', () => {
  it('recites the āyah on a tap, with the reader’s own reciter, and stops at its end', async () => {
    setReciter('husary');
    setAyahReciter('minshawi');
    await open('one', 2);
    await press('recite-row');
    expect(mockRecitation).toHaveBeenCalledWith('minshawi', 1);
    expect(now()).toMatchObject({ from: 10.4, updateMs: 100, title: 'Al-Faatiha' });
    await at(10.5);
    expect(screen.getByLabelText('Stop recitation, āyah 2')).toBeTruthy();
    await at(20.0);
    expect(now().did).toEqual([]);
    await at(20.2);
    expect(now().did).toEqual(['close']);
    expect(screen.getByLabelText('Recite this ayah, āyah 2')).toBeTruthy();
    expect(place()).toContain('2 of 7');
  });

  it('stops on a second tap, and when another āyah is opened', async () => {
    await open('one');
    await press('recite-row');
    await press('recite-row');
    expect(now().did).toEqual(['close']);
    await press('recite-row');
    await press('next-ayah');
    expect(now().did).toEqual(['close']);
    expect(mockOpened).toHaveLength(2);
  });

  it('auto-play: opens the next āyah and plays on without a cut, to the end of the surah', async () => {
    setAutoPlay(true);
    await open('one', 5);
    await press('recite-row');
    await at(45);
    await at(50.2);
    expect(place()).toContain('6 of 7');
    await at(50.5);
    await at(60.2);
    expect(place()).toContain('7 of 7');
    expect(now().did).toEqual([]);
    await at(69);
    await at(70, { ended: true, playing: false });
    expect(now().did).toEqual(['close']);
    expect(place()).toContain('7 of 7');
    expect(mockOpened).toHaveLength(1);
  });

  it('auto-play without moving on: stays, and recites the next āyah once it is opened', async () => {
    setAutoPlay(true);
    setAutoNext(false);
    await open('one');
    await press('recite-row');
    await at(5);
    await at(10.2);
    expect(place()).toContain('1 of 7');
    expect(now().did).toEqual(['close']);
    await press('next-ayah');
    expect(mockOpened).toHaveLength(2);
    expect(now().from).toBe(10.4);
  });

  it('auto-play: an āyah opened by hand is recited at once, from the same recording', async () => {
    setAutoPlay(true);
    await open('one');
    await press('recite-row');
    await at(5);
    await press('next-ayah');
    expect(now().did).toEqual(['seek 10.4', 'play']);
    // The place from before the move is not the end of the new āyah, nor is it inside it.
    await press('prev-ayah');
    await at(15);
    expect(place()).toContain('1 of 7');
    // Stopped by hand, the next āyah stays silent.
    await press('recite-row');
    await press('next-ayah');
    expect(mockOpened).toHaveLength(1);
  });

  it('another reciter is heard from the next āyah on', async () => {
    setAutoPlay(true);
    await open('one');
    await press('recite-row');
    await at(5);
    await act(async () => setAyahReciter('maher'));
    expect(mockOpened).toHaveLength(1);
    await at(10.2);
    expect(mockRecitation).toHaveBeenLastCalledWith('maher', 1);
    expect(now().from).toBe(10.4);
  });

  it('says when it cannot be loaded, and has no āyah to play without times', async () => {
    mockRecitation.mockRejectedValueOnce(new Error('offline'));
    await open('one');
    await press('recite-row');
    expect(mockShow).toHaveBeenCalledWith(
      expect.stringContaining('could not be loaded'),
      'warning'
    );
    mockRecitation.mockResolvedValueOnce({ url: 'https://x/1.mp3', ayat: [] });
    await press('recite-row');
    expect(mockShow).toHaveBeenCalledTimes(2);
    expect(mockOpened).toHaveLength(0);
    expect(screen.getByLabelText('Recite this ayah, āyah 1')).toBeTruthy();
  });

  it('stops when another screen comes on top, and on leaving', async () => {
    const reader = await open('one');
    await press('recite-row');
    mockFocused = false;
    await reader.again();
    expect(now().did).toEqual(['close']);
    mockFocused = true;
    await reader.again();
    await press('recite-row');
    await act(async () => void (await reader.unmount()));
    expect(now().did).toEqual(['close']);
  });

  it('stopped while it is still opening, it never plays', async () => {
    let arrive: (v: unknown) => void = () => undefined;
    mockRecitation.mockReturnValueOnce(new Promise((r) => (arrive = r)));
    await open('one');
    await press('recite-row');
    await press('recite-row');
    await act(async () => arrive({ url: 'https://x/1.mp3', ayat: TIMES }));
    expect(mockOpened).toHaveLength(0);
  });
});

describe('List and Page', () => {
  it('has a bar: pause, go on, another speed, stop', async () => {
    await open('list');
    await press('recite-1:2');
    await at(11);
    expect(screen.getByText('Al-Faatiha · 2')).toBeTruthy();
    await press('recitation-toggle');
    expect(now().did).toEqual(['pause']);
    await at(11, { playing: false });
    await press('recitation-toggle');
    await press('recitation-speed');
    expect(now().did).toEqual(['pause', 'play', 'speed 1.25']);
    await press('recitation-stop');
    expect(screen.queryByTestId('recitation-bar')).toBeNull();
    await act(async () => setSpeed(1));
  });

  it('List: one āyah on a tap; with auto-play on down the surah, each counted as read', async () => {
    await open('list');
    await press('recite-1:1');
    await at(5);
    await at(10.2);
    expect(screen.queryByTestId('recitation-bar')).toBeNull();
    await act(async () => setAutoPlay(true));
    await press('recite-1:1');
    await at(5);
    await at(10.2);
    expect(screen.getByText('Al-Faatiha · 2')).toBeTruthy();
    expect(screen.getByTestId('counted-1:1')).toBeTruthy();
    expect(screen.queryByTestId('counted-1:2')).toBeNull();
  });

  it('Page: the āyah that was picked; with auto-play on down the surah to its end', async () => {
    await open('page');
    await press('page-ayah-1:3');
    await press('recite-row');
    await at(21);
    await at(30.2);
    expect(now().did).toEqual(['close']);
    await act(async () => setAutoPlay(true));
    await press('recite-row');
    expect(screen.queryByTestId('recite-row')).toBeNull();
    for (let n = 3; n < 7; n++) {
      await at(n * 10 - 5);
      await at(n * 10 + 0.2);
      expect(screen.getByText(`Al-Faatiha · ${n + 1}`)).toBeTruthy();
    }
    // One recording all along, with no cut between the āyāt.
    expect(mockOpened).toHaveLength(2);
    expect(now().did).toEqual([]);
    await at(65);
    await at(70, { ended: true, playing: false });
    expect(screen.queryByTestId('recitation-bar')).toBeNull();
  });

  it.each([
    ['list', ['recite-1:1']],
    ['page', ['page-ayah-1:1', 'recite-row']],
  ] as const)(
    '%s: auto-play goes on also with "Move to the next āyah" off, which is for One āyah',
    async (view, taps) => {
      setAutoPlay(true);
      setAutoNext(false);
      await open(view);
      for (const id of taps) await press(id);
      expect(screen.queryByTestId('recite-row')).toBeNull();
      for (let n = 1; n < 4; n++) {
        await at(n * 10 - 5);
        await at(n * 10 + 0.2);
        expect(screen.getByText(`Al-Faatiha · ${n + 1}`)).toBeTruthy();
      }
    }
  );

  it('another view stops it', async () => {
    await open('list');
    await press('recite-1:1');
    await act(async () => setReaderView('one'));
    expect(now().did).toEqual(['close']);
  });
});
