import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { isReachable, REACH_WAIT_MS } from '@/features/quran/api/reachable';
import { useQuranToday } from '@/features/quran/hooks/useQuranToday';
import { QURAN_SITE } from '@/features/quran/logic/site';
import { QuranScreen } from '@/features/quran/screens/QuranScreen';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { queryClient, setCacheOwner } from '@/lib/query';
import { Text } from '@/ui/Text';

// BETA-01: the Quran tab opens the website's Quran until the app has its own reader.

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
jest.mock('expo-router', () => ({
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
async function open() {
  await render(
    <QueryClientProvider client={queryClient()}>
      <Numbers />
      <QuranScreen />
    </QueryClientProvider>
  );
  await settle();
}

beforeEach(() => {
  setLang('en');
  setCacheOwner(null);
  health = async () => ({ ok: true });
  mockRequest
    .mockReset()
    .mockImplementation((path: string) =>
      path === '/health'
        ? health()
        : Promise.resolve({ todayAyat: 10 + summaryReads(), profile: { dailyGoalAyat: 20 } })
    );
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

test('the addresses are fixed pages of the website and carry nothing else', () => {
  expect(QURAN_SITE).toEqual({
    read: 'https://bustandeen.com/quran/read',
    listen: 'https://bustandeen.com/quran/listen',
    goal: 'https://bustandeen.com/quran',
    khatam: 'https://bustandeen.com/quran/khatam',
    hifz: 'https://bustandeen.com/quran/hifz',
  });
  for (const url of Object.values(QURAN_SITE)) expect(url).not.toMatch(/[?#@]/);
});

test.each(['read', 'listen', 'goal', 'khatam', 'hifz'] as const)(
  '%s opens its page, signed in, with no account in the address or the check',
  async (page) => {
    setCacheOwner('u1');
    await open();
    await press(`quran-${page}`);
    expect(mockOpen.mock.calls).toEqual([[QURAN_SITE[page]]]);
    expect(mockRequest).toHaveBeenCalledWith('/health', { auth: 'none' });
  }
);

test('offline: a message and no browser; it goes away when the next try works', async () => {
  health = () => Promise.reject(new ApiError({ kind: 'network' }));
  await open();
  await press('quran-read');
  expect(mockOpen).not.toHaveBeenCalled();
  expect(screen.getByText("You're offline. Connect and try again.")).toBeTruthy();
  health = async () => ({ ok: true });
  await press('quran-read');
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("You're offline. Connect and try again.")).toBeNull();
});

test('the message does not wait for the next visit to the tab', async () => {
  health = () => Promise.reject(new ApiError({ kind: 'network' }));
  await open();
  await press('quran-read');
  expect(screen.getByText("You're offline. Connect and try again.")).toBeTruthy();
  await act(async () => mockLeave());
  expect(screen.queryByText("You're offline. Connect and try again.")).toBeNull();
});

test('a browser that will not open gives a message, not a crash', async () => {
  mockOpen.mockRejectedValue(new Error('no browser'));
  await open();
  await press('quran-listen');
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
  await press('quran-read');
  await press('quran-listen');
  await act(async () => answer());
  await settle();
  expect(mockOpen.mock.calls).toEqual([[QURAN_SITE.read]]);
});

test('back from the website, today’s numbers are read again, once', async () => {
  setCacheOwner('u1');
  await open();
  expect(summaryReads()).toBe(1);
  await act(async () => appState('active'));
  await settle();
  expect(summaryReads()).toBe(1);
  await press('quran-read');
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
  await press('quran-read');
  expect(summaryReads()).toBe(2);
});

test.each([
  [
    'en',
    'Read, opens bustandeen.com',
    'Khatam, opens bustandeen.com, Surah 1 to 114, at your own pace',
  ],
  ['bn', 'পড়ুন, bustandeen.com খুলবে', 'খতম, bustandeen.com খুলবে, সূরা ১ থেকে ১১৪, নিজের গতিতে'],
] as const)(
  '%s: a screen reader hears that a link opens the website',
  async (lang, read, khatam) => {
    setLang(lang);
    await open();
    for (const name of [read, khatam])
      expect(screen.getByLabelText(name).props.accessibilityRole).toBe('link');
  }
);
