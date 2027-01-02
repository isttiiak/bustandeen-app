import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import QuranTab from '@/app/(tabs)/quran';
import HifzRoute from '@/app/quran/hifz';
import KhatamReadRoute from '@/app/quran/khatam-read';
import KhatamRoute from '@/app/quran/khatam';
import ListenRoute from '@/app/quran/listen';
import ReadRoute from '@/app/quran/read/[surah]';
import SavedRoute from '@/app/quran/saved';
import SpecialRoute from '@/app/quran/special';
import SurahsRoute from '@/app/quran/surahs';
import { isReachable, REACH_WAIT_MS } from '@/features/quran/api/reachable';
import { useQuranToday } from '@/features/quran/hooks/useQuranToday';
import { GUEST_SUMMARY } from '@/features/quran/logic/khatam';
import { QURAN_SITE } from '@/features/quran/logic/site';
import { partFrom } from '@/features/quran/screens/SpecialScreen';
import { spotFrom } from '@/features/quran/useQuranNav';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { ToastProvider } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

// P6-18: the Quran tab opens the app's own Quran; one link leads to what stays on the website (D46).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockOpen = jest.fn();
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (...a: unknown[]) => mockOpen(...a) }));
let mockLeave: () => void = () => undefined;
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('@/features/auth/profile', () => ({ useAccountGender: () => null }));
jest.mock('@/features/rayhanah/hooks/useRayhanahExcuse', () => ({
  useDiscreet: () => false,
  useRayhanahExcuse: () => ({ running: false }),
}));
jest.mock('@/platform/recitation', () => ({ openSound: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (run: () => () => void) =>
    jest.requireActual('react').useEffect(() => {
      mockLeave = run();
      return mockLeave;
    }, [run]),
}));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: (...a: unknown[]) => mockRequest(...a) },
}));

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
const summaryReads = () => mockRequest.mock.calls.filter(([p]) => p === '/quran/summary').length;
let health: () => Promise<unknown>;
let appState: (s: AppStateStatus) => void;

/** Stands in for the Ramadan page, which reads the same numbers. */
function Numbers() {
  return <Text testID="ayat">{String(useQuranToday().data?.ayat ?? '-')}</Text>;
}
async function open(Screen: ComponentType = QuranTab) {
  await render(
    <QueryClientProvider client={queryClient()}>
      <Numbers />
      <ToastProvider>
        <Screen />
      </ToastProvider>
    </QueryClientProvider>
  );
  await settle();
}

beforeEach(() => {
  setLang('en');
  setCacheOwner(null);
  health = async () => ({ ok: true });
  mockRequest.mockReset().mockImplementation((path: string) =>
    path === '/health'
      ? health()
      : Promise.resolve({
          ...GUEST_SUMMARY,
          todayAyat: 10 + summaryReads(),
          profile: { ...GUEST_SUMMARY.profile, dailyGoalAyat: 20 },
        })
  );
  mockParams = {};
  prefStore.remove(PREF_KEYS.quranLast);
  for (const f of [mockRouter.push, mockRouter.replace, mockRouter.back]) f.mockClear();
  mockRouter.canGoBack.mockReturnValue(true);
  mockOpen.mockReset().mockResolvedValue({ type: 'opened' });
  const listeners: ((s: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
    listeners.push(fn as (s: AppStateStatus) => void);
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  appState = (s) => listeners.forEach((fn) => fn(s));
});
afterEach(() => {
  queryClient().clear();
  setCacheOwner(null);
  jest.restoreAllMocks();
});

test('the address is a fixed page of the website and carries nothing else', () => {
  expect(QURAN_SITE).toBe('https://bustandeen.com/quran');
});

test('the website link is marked, and opens with no account in the address or the check', async () => {
  setCacheOwner('u1');
  await open();
  const link = screen.getByTestId('quran-site');
  expect(link.props.accessibilityRole).toBe('link');
  expect(link.props.accessibilityLabel).toContain('opens bustandeen.com');
  await press('quran-site');
  expect(mockOpen.mock.calls).toEqual([[QURAN_SITE]]);
  expect(mockRequest).toHaveBeenCalledWith('/health', { auth: 'none' });
});

test('offline: a message and no browser; it goes away when the next try works', async () => {
  health = () => Promise.reject(new ApiError({ kind: 'network' }));
  await open();
  await press('quran-site');
  expect(mockOpen).not.toHaveBeenCalled();
  expect(screen.getByText("You're offline. Connect and try again.")).toBeTruthy();
  health = async () => ({ ok: true });
  await press('quran-site');
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("You're offline. Connect and try again.")).toBeNull();
});

test('the message does not wait for the next visit to the tab', async () => {
  health = () => Promise.reject(new ApiError({ kind: 'network' }));
  await open();
  await press('quran-site');
  expect(screen.getByText("You're offline. Connect and try again.")).toBeTruthy();
  await act(async () => mockLeave());
  expect(screen.queryByText("You're offline. Connect and try again.")).toBeNull();
});

test('a browser that will not open gives a message, not a crash', async () => {
  mockOpen.mockRejectedValue(new Error('no browser'));
  await open();
  await press('quran-site');
  expect(screen.getByText('The website could not be opened. Please try again.')).toBeTruthy();
});

test('a server error or a slow answer does not stop the page from opening', async () => {
  health = () => Promise.reject(new ApiError({ kind: 'http', status: 503 }));
  await expect(isReachable()).resolves.toBe(true);
  jest.useFakeTimers();
  try {
    health = () => new Promise(() => undefined);
    const answer = isReachable();
    jest.advanceTimersByTime(REACH_WAIT_MS);
    await expect(answer).resolves.toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

test('a second tap while the first is still opening does nothing', async () => {
  let answer: () => void = () => undefined;
  health = () => new Promise((resolve) => (answer = () => resolve({ ok: true })));
  await open();
  await press('quran-site');
  await press('quran-site');
  await act(async () => answer());
  await settle();
  expect(mockOpen.mock.calls).toEqual([[QURAN_SITE]]);
});

test('back from the website, today’s numbers are read again, once', async () => {
  setCacheOwner('u1');
  await open();
  expect(summaryReads()).toBe(1);
  await act(async () => appState('active'));
  await settle();
  expect(summaryReads()).toBe(1);
  await press('quran-site');
  expect(summaryReads()).toBe(1);
  await act(async () => (appState('background'), appState('active')));
  await settle();
  expect(summaryReads()).toBe(2);
  await act(async () => appState('active'));
  await settle();
  expect(summaryReads()).toBe(2);
});

test('iOS answers when the page is closed: the numbers are read again then', async () => {
  setCacheOwner('u1');
  mockOpen.mockResolvedValue({ type: 'cancel' });
  await open();
  await press('quran-site');
  expect(summaryReads()).toBe(2);
});

test.each([
  ['en', 'Also on the website, opens bustandeen.com, Your reading numbers'],
  ['bn', 'ওয়েবসাইটে আরও আছে, bustandeen.com খুলবে, আপনার পড়ার পরিসংখ্যান'],
] as const)('%s: a screen reader hears that the link opens the website', async (lang, start) => {
  setLang(lang);
  await open();
  expect(screen.getByTestId('quran-site').props.accessibilityLabel).toContain(start);
});

describe('the ways from the tab', () => {
  it.each([
    ['quran-browse', '/quran/surahs'],
    ['quran-listen-open', '/quran/listen'],
    ['quran-saved-open', '/quran/saved'],
    ['quran-special-open', '/quran/special'],
    ['quran-hifz-open', '/quran/hifz'],
    ['quran-khatam', '/quran/khatam'],
  ])('%s opens %s in the app, also for a guest without a connection', async (id, path) => {
    mockRequest.mockRejectedValue(new ApiError({ kind: 'network' }));
    await open();
    await press(id);
    expect(mockRouter.push.mock.calls).toEqual([[path]]);
    expect(mockOpen).not.toHaveBeenCalled();
  });

  it('goes on at the last place read', async () => {
    prefStore.setString(PREF_KEYS.quranLast, '{"surah":67,"ayah":5}');
    await open();
    await press('quran-continue');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/quran/read/[surah]',
      params: { surah: '67', start: '5' },
    });
  });
});

describe('each address has its screen, for a guest without a connection', () => {
  beforeEach(() => mockRequest.mockRejectedValue(new ApiError({ kind: 'network' })));

  it.each([
    ['surahs', SurahsRoute],
    ['saved', SavedRoute],
    ['special', SpecialRoute],
    ['hifz', HifzRoute],
    ['listen', ListenRoute],
    ['khatam', KhatamRoute],
    ['khatam-read', KhatamReadRoute],
  ])('%s, with a way back', async (_name, Route) => {
    await open(Route);
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('the reader opens the āyah asked for; opened from a link, back leads to the tab', async () => {
    mockParams = { surah: '67', start: '5' };
    mockRouter.canGoBack.mockReturnValue(false);
    await open(ReadRoute);
    expect(screen.getByTestId('reader-place').props.accessibilityLabel).toContain('5 of 30');
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/quran');
  });

  it.each(['115', '0', 'abc', '2x'])('surah "%s" says it cannot be opened', async (surah) => {
    mockParams = { surah };
    await open(ReadRoute);
    expect(screen.queryByTestId('reader-place')).toBeNull();
    expect(screen.getByLabelText('Back')).toBeTruthy();
  });

  it('the duas are opened by their own address, and from the empty list of saved ones', async () => {
    mockParams = { part: 'duas' };
    await open(SpecialRoute);
    expect(screen.getByTestId('special-dua-yunus')).toBeTruthy();
    expect(partFrom('nothing')).toBe('surahs');
    await screen.unmount();
    await open(SavedRoute);
    await fireEvent.press(screen.getByLabelText('Duas'));
    await press('saved-browse');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/quran/special',
      params: { part: 'duas' },
    });
  });

  it('a dua takes its name along to the reader, which then tells its story', async () => {
    mockParams = { part: 'duas' };
    await open(SpecialRoute);
    await press('special-dua-musa');
    const params = { surah: '20', start: '25', dua: 'dua-musa' };
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/quran/read/[surah]', params });
    await screen.unmount();
    mockParams = params;
    await open(ReadRoute);
    expect(screen.getByTestId('dua-story-open')).toBeTruthy();
  });

  it('a wrong start is left out', () => {
    expect(spotFrom({ surah: '2', start: 'x' })).toEqual({ surah: 2 });
    expect(spotFrom({ surah: '2', start: '142' })).toEqual({ surah: 2, ayah: 142 });
  });
});
