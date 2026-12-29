import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { MoreScreen } from '@/features/settings/screens/MoreScreen';
import { setLang } from '@/features/settings/langStore';
import { zikrStore } from '@/features/zikr/store';
import { kv } from '@/lib/kv';
import { PREF_KEYS } from '@/lib/prefs';
import { uiPrefs } from '@/lib/uiPrefs';
import { hapticsEnabled } from '@/ui/haptics';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

// The zikr store over Node's SQLite with the real migrations (the phone uses SQLCipher).
jest.mock('@/features/zikr/data/sqlite', () => ({
  openZikrDatabase: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    return helpers.runner(await helpers.openMigrated());
  },
}));

const mockAuth: { status: string; user: { uid: string; email: string } | null } = {
  status: 'guest',
  user: null,
};
jest.mock('@/features/auth/store', () => {
  const store = { get: () => mockAuth, subscribe: () => () => true };
  return { authStore: () => store, useAuth: () => mockAuth };
});

async function renderSettings() {
  await render(<MoreScreen />);
  await act(async () => {
    await zikrStore().start();
  });
}

describe('Settings', () => {
  beforeAll(() => setLang('en'));

  it('shows the sections that work today', async () => {
    await renderSettings();
    const groups = [
      'Prayer Times',
      'Reminders',
      'Look and language',
      'Dates and calendar',
      'Zikr',
      'Accessibility',
      'About',
    ];
    for (const title of groups) expect(screen.getByText(title)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Daily target: 100 ·/ })).toBeOnTheScreen();
  });

  it('asks only a guest to sign in, and shows the account otherwise', async () => {
    await renderSettings();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeOnTheScreen();
    await screen.unmount();

    try {
      for (const status of ['signed_in', 'unverified']) {
        Object.assign(mockAuth, { status, user: { uid: 'u1', email: 'test@example.com' } });
        await renderSettings();
        expect(screen.getByRole('button', { name: 'Account: test@example.com' })).toBeOnTheScreen();
        expect(screen.queryByText('Sign In')).toBeNull();
        await screen.unmount();
      }
    } finally {
      Object.assign(mockAuth, { status: 'guest', user: null });
    }
  });

  it('turns every haptic off and on, saved under the web key', async () => {
    await renderSettings();
    const toggle = screen.getByRole('switch', { name: 'Vibration feedback' });
    await fireEvent.press(toggle);
    expect(hapticsEnabled()).toBe(false);
    expect(kv.getString(PREF_KEYS.vibration)).toBe('0');
    await fireEvent.press(toggle);
    expect(hapticsEnabled()).toBe(true);
    expect(kv.getString(PREF_KEYS.vibration)).toBe('1');
  });

  it('saves the reduce animations choice under the web key', async () => {
    await renderSettings();
    // The dev-only design review further down has its own On/Off; Accessibility comes first.
    await fireEvent.press(screen.getAllByRole('radio', { name: 'On' })[0]!);
    expect(uiPrefs.get().reduceMotion).toBe('on');
    expect(kv.getString(PREF_KEYS.reduceMotion)).toBe('on');
    await fireEvent.press(screen.getByRole('radio', { name: 'Auto' }));
    expect(kv.getString(PREF_KEYS.reduceMotion)).toBe('auto');
  });

  it('sets the daily zikr goal and grace days, and refuses an out-of-range number', async () => {
    await renderSettings();
    await fireEvent.press(screen.getByTestId('settings-goal'));
    await fireEvent.changeText(screen.getByTestId('goal-input'), '0');
    await fireEvent.press(screen.getByTestId('goal-save'));
    expect(screen.getByText('From 1 to 100000')).toBeOnTheScreen();
    expect(zikrStore().get().goal.dailyTarget).toBe(100);

    await fireEvent.changeText(screen.getByTestId('goal-input'), '');
    await fireEvent.press(screen.getByTestId('goal-300'));
    await fireEvent.press(screen.getByRole('radio', { name: '2' }));
    await fireEvent.press(screen.getByTestId('goal-save'));
    expect(zikrStore().get().goal).toEqual({ dailyTarget: 300, graceDays: 2 });
    expect(screen.getByRole('button', { name: /^Daily target: 300 ·.*: 2$/ })).toBeOnTheScreen();
  });

  it('says each choice on its row and opens the choices from there', async () => {
    await renderSettings();
    await fireEvent.press(screen.getByTestId('settings-theme'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Sand' }));
    expect(screen.getByRole('button', { name: 'Appearance: Sand' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    await screen.unmount();

    await renderSettings();
    await fireEvent.press(screen.getByTestId('settings-day-start'));
    await fireEvent.press(screen.getByTestId('day-start-midnight'));
    expect(
      screen.getByRole('button', { name: 'Tracking day boundary: Midnight' })
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('day-start-fajr'));
    await screen.unmount();

    await renderSettings();
    await fireEvent.press(screen.getByTestId('settings-hijri'));
    await fireEvent.press(screen.getByTestId('hijri-offset--1'));
    expect(screen.getByTestId('settings-hijri')).toHaveAccessibleName(/−1 day/);
    await fireEvent.press(screen.getByTestId('hijri-auto'));
    expect(screen.getByTestId('settings-hijri')).toHaveAccessibleName(/Automatic/);
  });

  it('has the suhoor and iftar reminders beside those of the prayers', async () => {
    await renderSettings();
    const row = screen.getByTestId('settings-fasting-reminders');
    expect(row).toHaveAccessibleName('Fasting reminders: Off');
    await fireEvent.press(row);
    await fireEvent.press(screen.getByTestId('remind-suhoor-30'));
    await fireEvent.press(screen.getByTestId('remind-iftar'));
    expect(row).toHaveAccessibleName(/Suhoor reminder: 30 min · Iftar reminder: On$/);
    await fireEvent(screen.getByTestId('remind-monThu'), 'press');
    expect(row).toHaveAccessibleName(/On · Mondays and Thursdays$/);
  });
});
