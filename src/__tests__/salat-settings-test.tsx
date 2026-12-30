import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { getAutoCountDhikr, getTasbihMode, setTasbihMode } from '@/features/salat/logic/dhikr';
import { SalatSettingsScreen } from '@/features/salat/screens/SalatSettingsScreen';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { prefStore } from '@/lib/prefs';
import { ownedKey, queryClient, setCacheOwner } from '@/lib/query';
import { ToastProvider } from '@/ui/Overlays';

// Salat settings, a page since 30 December 2026: the kaza count and its reset are the server's, the dhikr this phone's.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
  Redirect: () => null,
}));
let mockStatus = 'signed_in';
jest.mock('@/features/auth/store', () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock('@/features/notifications/components/PrayerRemindersRow', () => ({
  usePrayerRemindersState: () => 'On for all five salat',
}));
const mockCounting = jest.fn();
const mockReset = jest.fn();
let mockDebt: Record<string, unknown> | undefined;
jest.mock('@/features/salat/hooks/useSalatReads', () => ({
  useSalatDebt: () => ({ data: mockDebt }),
}));
jest.mock('@/features/salat/api/salat', () => ({
  ...jest.requireActual('@/features/salat/api/salat'),
  setSalatDebtCounting: (...a: unknown[]) => mockCounting(...a),
  resetSalatDebt: (...a: unknown[]) => mockReset(...a),
}));

const owed = { fajr: 2, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
const open = () =>
  render(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>
        <SalatSettingsScreen />
      </ToastProvider>
    </QueryClientProvider>
  );
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(async () => {
  jest.clearAllMocks();
  mockStatus = 'signed_in';
  mockDebt = { owed, totalOwed: 2, counting: true, since: '2026-12-01' };
  setCacheOwner('u1');
  queryClient().setQueryData(ownedKey('u1', 'salat', 'debt'), mockDebt);
  await act(async () => setLang('en'));
});
afterEach(() => {
  queryClient().clear();
  setCacheOwner(null);
});

it('opens the reminders, and keeps the dhikr choices on this phone', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('salat-settings-reminders'));
  expect(mockPush).toHaveBeenCalledWith('/prayer-reminders');
  const before = getAutoCountDhikr(prefStore);
  await fireEvent(screen.getByTestId('salat-settings-auto-count'), 'valueChange', !before);
  expect(getAutoCountDhikr(prefStore)).toBe(!before);
  await act(async () => setTasbihMode(prefStore, 'tahlil'));
  await fireEvent.press(screen.getByTestId('salat-settings-tasbih'));
  await fireEvent.press(screen.getByTestId('tasbih-mode-takbir34'));
  expect(getTasbihMode(prefStore)).toBe('takbir34');
  expect(screen.getByTestId('salat-settings-tasbih')).toHaveAccessibleName(/33 · 33 · 34/);
});

it('turning the count off asks the server; offline it says so and nothing changes', async () => {
  mockCounting.mockRejectedValueOnce(new ApiError({ kind: 'network' }));
  await open();
  await fireEvent(screen.getByTestId('salat-settings-counting'), 'valueChange', false);
  await settle();
  expect(mockCounting).toHaveBeenCalledWith('u1', false);
  expect(screen.getByText("You're offline. Connect and try again.")).toBeOnTheScreen();
  expect(screen.getByTestId('salat-settings-counting')).toBeChecked();
});

it('the kaza debt is reset only after a yes, and only offered while something is owed', async () => {
  mockReset.mockResolvedValue({ owed, totalOwed: 0, counting: true });
  const page = await open();
  await fireEvent.press(screen.getByTestId('kaza-debt-reset'));
  expect(mockReset).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(mockReset).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('kaza-debt-reset'));
  await fireEvent.press(screen.getByText('Yes, start fresh'));
  await settle();
  expect(mockReset).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Kaza debt reset. Counting fresh from today.')).toBeOnTheScreen();
  await page.unmount();
  mockDebt = { ...mockDebt, totalOwed: 0 };
  await open();
  expect(screen.queryByTestId('kaza-debt-reset')).toBeNull();
});

it('before the server has answered nothing is said about the kaza count', async () => {
  mockDebt = undefined;
  await open();
  expect(screen.queryByTestId('salat-settings-counting')).toBeNull();
});
