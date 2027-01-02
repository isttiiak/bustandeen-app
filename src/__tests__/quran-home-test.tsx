import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as plainRender, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { khatamAt, GUEST_SUMMARY } from '@/features/quran/logic/khatam';
import { KhatamScreen } from '@/features/quran/screens/KhatamScreen';
import { QuranHomeScreen } from '@/features/quran/screens/QuranHomeScreen';
import { QuranSettingsScreen } from '@/features/quran/screens/QuranSettingsScreen';
import type { QuranSummary } from '@/features/quran/types';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { queryClient, setCacheOwner } from '@/lib/query';
import { ToastProvider } from '@/ui/Overlays';

// P6-08: the Quran home and the khatam page.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockDiscreet = false;
jest.mock('@/features/rayhanah/hooks/useRayhanahExcuse', () => ({
  useDiscreet: () => mockDiscreet,
  useRayhanahExcuse: () => ({ running: false }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, canGoBack: () => true, back: jest.fn() }),
  useFocusEffect: () => undefined,
}));
const mockSummary = jest.fn();
const mockReset = jest.fn();
const mockClear = jest.fn();
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
jest.mock('@/features/quran/api/summary', () => ({
  fetchQuranSummary: () => mockSummary(),
  resetKhatam: () => mockReset(),
  clearSessionDetails: (uid: string) => mockClear(uid),
}));
let mockAccount: string | null = null;
const mockQueued: { method: string; path: string; body: unknown }[] = [];
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => mockAccount,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  syncAccount: () => mockAccount,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    retryNow: () => undefined,
    enqueue: (op: (typeof mockQueued)[0]) => (mockQueued.push(op), 'op'),
    replaceKeyed: (op: (typeof mockQueued)[0]) => (mockQueued.push(op), 'op'),
    flush: async () => undefined,
  }),
}));

const summary = (profile: Partial<QuranSummary['profile']>, rest: Partial<QuranSummary> = {}) => ({
  ...GUEST_SUMMARY,
  ...rest,
  profile: { ...GUEST_SUMMARY.profile, ...profile },
});
const go = {
  onBrowse: jest.fn(),
  onSaved: jest.fn(),
  onSpecial: jest.fn(),
  onHifz: jest.fn(),
  onListen: jest.fn(),
  onOpen: jest.fn(),
  onKhatam: jest.fn(),
  onReadKhatam: jest.fn(),
};
const render = (ui: ReactElement) =>
  plainRender(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>
  );
const signIn = (s: QuranSummary) => {
  mockAccount = 'u1';
  setCacheOwner('u1');
  mockSummary.mockResolvedValue(s);
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockAccount = null;
  mockDiscreet = false;
  mockQueued.length = 0;
  setCacheOwner(null);
  queryClient().clear();
  await act(async () => setLang('en'));
});
afterEach(() => queryClient().clear());

describe('the place in the khatam', () => {
  it('is the next āyah to read, with its juz and share', () => {
    expect(khatamAt(GUEST_SUMMARY.profile)).toEqual({
      started: false,
      next: { surah: 1, ayah: 1 },
      juz: 1,
      read: 0,
      percent: 0,
    });
    // Al-Fātiḥah read: 7 of 6,236.
    const at = khatamAt({ ...GUEST_SUMMARY.profile, currentAyah: 7 });
    expect(at).toMatchObject({ started: true, next: { surah: 2, ayah: 1 }, juz: 1, percent: 0.1 });
    expect(khatamAt({ ...GUEST_SUMMARY.profile, currentAyah: 6235 })).toMatchObject({
      next: { surah: 114, ayah: 6 },
      juz: 30,
      percent: 100,
    });
  });
});

describe('the Quran home', () => {
  it('in discreet mode the week’s bars are not drawn: empty days beside a streak would tell why', async () => {
    signIn(summary({}, { streak: 9 }));
    const hidden = { includeHiddenElements: true };
    const { unmount } = await render(<QuranHomeScreen {...go} />);
    expect(await screen.findByTestId('quran-week', hidden)).toBeOnTheScreen();
    await unmount();
    mockDiscreet = true;
    await render(<QuranHomeScreen {...go} />);
    expect(await screen.findByText(/9 day streak/)).toBeOnTheScreen();
    expect(screen.queryByTestId('quran-week', hidden)).toBeNull();
  });

  it('shows today against the goal, the streak and the khatam', async () => {
    signIn(
      summary(
        { dailyGoalAyat: 10, currentAyah: 7, khatamStartedAt: '2026-12-01T00:00:00Z' },
        {
          todayAyat: 12,
          goalMet: true,
          streak: 4,
          bestStreak: 9,
          todayByTrack: { khatam: 5, read: 7, listen: 0 },
        }
      )
    );
    await render(<QuranHomeScreen {...go} />);
    expect(await screen.findByText('Goal reached!')).toBeTruthy();
    expect(screen.getByText('/ 10')).toBeTruthy();
    expect(screen.getByLabelText('12 of 10 goal')).toBeTruthy();
    expect(screen.getByText('Khatam 5 · Reading 7')).toBeTruthy();
    expect(screen.getByText('4 day streak')).toBeTruthy();
    expect(screen.getByText('Best streak: 9')).toBeTruthy();
    expect(screen.getByText('at Al-Baqara 2:1 · 0 completed')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('quran-khatam-go'));
    expect(go.onReadKhatam).toHaveBeenCalled();
    expect(mockQueued).toEqual([]);
  });

  it('sets a goal, also one typed in Bangla digits; 0 is no goal', async () => {
    signIn(summary({ dailyGoalAyat: 5 }));
    await render(<QuranSettingsScreen />);
    expect(await screen.findByTestId('quran-settings-goal')).toHaveAccessibleName(
      'Daily Quran goal: 5 āyāt a day'
    );
    await fireEvent.press(screen.getByTestId('quran-settings-goal'));
    await fireEvent.changeText(screen.getByTestId('goal-field'), '7000');
    await fireEvent.press(screen.getByTestId('goal-save'));
    expect(mockQueued).toEqual([]);
    await fireEvent.changeText(screen.getByTestId('goal-field'), '১৫');
    await fireEvent.press(screen.getByTestId('goal-save'));
    expect(mockQueued.at(-1)).toMatchObject({
      method: 'PATCH',
      path: '/quran/profile',
      body: { dailyGoalAyat: 15 },
    });
    await fireEvent.press(screen.getByTestId('quran-settings-goal'));
    await fireEvent.press(screen.getByTestId('goal-0'));
    await fireEvent.press(screen.getByTestId('goal-save'));
    expect(mockQueued.at(-1)).toMatchObject({ body: { dailyGoalAyat: 0 } });
  });

  it('session details: the switch shows the account’s choice and saves the other', async () => {
    signIn(summary({ sessionDetails: false }));
    await render(<QuranSettingsScreen />);
    await screen.findByTestId('quran-settings-goal');
    const toggle = screen.getByRole('switch', { name: 'Keep session details' });
    expect(toggle).not.toBeChecked();
    await fireEvent.press(toggle);
    expect(mockQueued).toMatchObject([
      { method: 'PATCH', path: '/quran/profile', body: { sessionDetails: true } },
    ]);
  });

  it('session details are cleared only after a yes, and a failure says so in the question', async () => {
    signIn(summary({}));
    await render(<QuranSettingsScreen />);
    await screen.findByTestId('quran-settings-goal');
    await fireEvent.press(screen.getByText('Clear the details of past sessions'));
    expect(screen.getByText(/This cannot be undone/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Cancel'));
    expect(mockClear).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Clear the details of past sessions'));
    mockClear.mockRejectedValueOnce(new ApiError({ kind: 'network' }));
    await fireEvent.press(screen.getByTestId('session-details-clear-yes'));
    expect(await screen.findByText("You're offline. Connect and try again.")).toBeOnTheScreen();
    mockClear.mockRejectedValueOnce(new ApiError({ kind: 'http', status: 500 }));
    await fireEvent.press(screen.getByTestId('session-details-clear-yes'));
    expect(await screen.findByText('Could not save. Please try again.')).toBeOnTheScreen();
    expect(screen.queryByText('Session details cleared')).toBeNull();

    mockClear.mockResolvedValueOnce(undefined);
    await fireEvent.press(screen.getByTestId('session-details-clear-yes'));
    expect(await screen.findByText('Session details cleared')).toBeOnTheScreen();
    expect(mockClear.mock.calls).toEqual([['u1'], ['u1'], ['u1']]);
    expect(mockQueued).toEqual([]);
  });

  it('is open to a guest, who signs in before anything is saved', async () => {
    await render(<QuranHomeScreen {...go} />);
    expect(screen.getByTestId('reading-guest')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('quran-khatam-go'));
    await fireEvent.press(screen.getByTestId('quran-goal-open'));
    expect(mockPush.mock.calls).toEqual([['/sign-in'], ['/quran/settings']]);
    expect(mockQueued).toEqual([]);
    expect(mockSummary).not.toHaveBeenCalled();
  });

  it('settings for a guest: reading and listening, without a goal or a history to keep', async () => {
    await render(<QuranSettingsScreen />);
    expect(screen.getByTestId('reading-guest')).toBeTruthy();
    expect(screen.queryByTestId('quran-settings-goal')).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Keep session details' })).toBeNull();
    await fireEvent.press(screen.getByTestId('quran-settings-listening'));
    expect(screen.getByTestId('listen-counts')).toBeTruthy();
  });
});

describe('the khatam page', () => {
  it('begins only when asked, and then reads', async () => {
    signIn(summary({}));
    const read = jest.fn();
    await render(<KhatamScreen onBack={jest.fn()} onRead={read} />);
    await fireEvent.press(await screen.findByText('Begin from Al-Fatihah'));
    expect(mockQueued.at(-1)).toMatchObject({ method: 'POST', path: '/quran/khatam/start' });
    expect(read).toHaveBeenCalled();
    expect(screen.queryByTestId('khatam-reset')).toBeNull();
  });

  it('shows the numbers of the khatam alone, and starts over only after a yes', async () => {
    signIn(
      summary(
        { currentAyah: 7, khatmCount: 2, khatamStartedAt: '2026-12-01T00:00:00Z' },
        { khatam: { last30Ayat: 7, activeDays30: 1, pace: 3 }, estDaysToKhatm: 2077 }
      )
    );
    await render(<KhatamScreen onBack={jest.fn()} onRead={jest.fn()} />);
    expect(await screen.findByText('Continue from 2:1')).toBeTruthy();
    expect(screen.getByText('ayah 1 of 286 · Juz 1')).toBeTruthy();
    expect(screen.getByText('est. 2077 days')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('khatam-reset'));
    expect(mockReset).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('khatam-reset-yes'));
    expect(mockReset).toHaveBeenCalledTimes(1);
  });
});
