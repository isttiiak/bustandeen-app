import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { saveListenPlace } from '@/features/quran/listenPrefs';
import { ListenScreen } from '@/features/quran/screens/ListenScreen';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import type { OpenSound } from '@/platform/recitation';
import { ToastProvider } from '@/ui/Overlays';

// P6-15: the Listen page (web `pages/QuranListen.tsx`).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockFocused = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-1' }));
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
let mockGender: string | null = null;
jest.mock('@/features/auth/profile', () => ({ useAccountGender: () => mockGender }));
let mockDiscreet = false;
jest.mock('@/features/rayhanah/hooks/useRayhanahExcuse', () => ({
  useDiscreet: () => mockDiscreet,
}));
const mockRecitation = jest.fn();
jest.mock('@/features/quran/api/recitation', () => ({
  recitationOf: (...a: unknown[]) => mockRecitation(...a),
}));
jest.mock('@/features/quran/api/listened', () => ({
  fetchListened: async () => [{ id: 'earlier', sec: 65 }],
}));
let mockSound: OpenSound | null = null;
const mockPlayer = { play: jest.fn(), pause: jest.fn(), seek: jest.fn(), setSpeed: jest.fn() };
const mockClose = jest.fn();
jest.mock('@/platform/recitation', () => ({
  openSound: async (s: OpenSound) => {
    mockSound = s;
    return { ...mockPlayer, close: mockClose };
  },
}));
let mockAccount: string | null = null;
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => mockAccount,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  syncAccount: () => mockAccount,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    enqueue: () => 'op',
    replaceKeyed: () => 'op',
    flush: async () => undefined,
  }),
}));

const show = async () => {
  await render(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>
        <ListenScreen onBack={jest.fn()} />
      </ToastProvider>
    </QueryClientProvider>
  );
  await act(async () => undefined);
};
const press = async (id: string) => {
  await act(async () => void (await fireEvent.press(screen.getByTestId(id))));
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockSound = null;
  mockAccount = null;
  mockGender = null;
  mockDiscreet = false;
  mockRecitation.mockResolvedValue({ url: 'https://download.quranicaudio.com/1.mp3', ayat: [] });
  setCacheOwner(null);
  queryClient().clear();
  for (const k of ['quranLastSurah', 'quranListenPos', 'quranReciter', 'quranSpeed'] as const) {
    prefStore.remove(PREF_KEYS[k]);
  }
  await act(async () => setLang('en'));
});

it('a guest listens, is told that nothing is counted, and the lock screen names the surah', async () => {
  await show();
  expect(screen.getByText('Sign in to count your listening.')).toBeTruthy();
  await press('listen-play');
  expect(mockRecitation).toHaveBeenCalledWith('dossari', 1);
  expect(mockSound).toMatchObject({ title: 'Al-Faatiha', artist: 'Yasser Al-Dossari', from: 0 });
  await act(async () =>
    mockSound!.onSound({ playing: true, buffering: false, at: 5, duration: 60, ended: false })
  );
  expect(screen.getByLabelText('Pause')).toBeTruthy();
  expect(screen.getByTestId('listen-seek').props.accessibilityValue.text).toBe('0:05 of 1:00');
  await act(async () => void (await screen.unmount()));
  expect(mockClose).toHaveBeenCalled();
});

it('offers to continue, and starts a little before the place', async () => {
  prefStore.setString(PREF_KEYS.quranLastSurah, '2');
  saveListenPlace(2, 'dossari', 3700, 1);
  await show();
  expect(screen.getByText(/You stopped Al-Baqara at 1:01:40\./)).toBeTruthy();
  await press('continue-listening');
  expect(mockSound?.from).toBe(3698);
});

it('asks nothing while another page is in front', async () => {
  prefStore.setString(PREF_KEYS.quranLastSurah, '2');
  saveListenPlace(2, 'dossari', 3700, 1);
  mockFocused = false;
  await show();
  mockFocused = true;
  expect(screen.queryByTestId('continue-listening')).toBeNull();
});

it('says when the recitation cannot be loaded, and Play tries again', async () => {
  mockRecitation.mockRejectedValueOnce(new Error('offline'));
  await show();
  await press('listen-play');
  expect(screen.getByText(/could not be loaded/)).toBeTruthy();
  await press('listen-play');
  expect(screen.queryByText(/could not be loaded/)).toBeNull();
  expect(mockSound).not.toBeNull();
});

it('next surah and another reciter are remembered', async () => {
  await show();
  await press('listen-next');
  expect(prefStore.getString(PREF_KEYS.quranLastSurah)).toBe('2');
  await press('listen-options');
  await press('reciter-husary');
  await press('listen-play');
  expect(mockRecitation).toHaveBeenCalledWith('husary', 2);
});

it('shows the day’s listening of an account', async () => {
  mockAccount = 'u1';
  setCacheOwner('u1');
  await show();
  expect(await screen.findByText('Listened today 1:05')).toBeTruthy();
});

it('says a word about her days only to a sister who does not hide them', async () => {
  mockGender = 'female';
  await show();
  expect(screen.getByTestId('listen-rayhanah')).toBeTruthy();
  await act(async () => void (await screen.unmount()));
  mockDiscreet = true;
  await show();
  expect(screen.queryByTestId('listen-rayhanah')).toBeNull();
});
