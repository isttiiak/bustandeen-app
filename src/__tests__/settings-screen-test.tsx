import { fireEvent, render, screen } from '@testing-library/react-native';

import { applyServerProfile } from '@/features/auth/profile';
import { MoreScreen } from '@/features/settings/screens/MoreScreen';
import { SettingsSectionScreen } from '@/features/settings/screens/SettingsSectionScreen';
import type { SettingsSection } from '@/features/settings/sections';
import { setLang } from '@/features/settings/langStore';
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

let mockSection: string;
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ section: mockSection }),
  Redirect: ({ href }: { href: string }) => {
    mockRouter.replace(href);
    return null;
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

const row = (section: SettingsSection) => screen.getByTestId(`settings-open-${section}`);
/** The page a row of More opens. */
async function openSection(section: string) {
  mockSection = section;
  await render(<SettingsSectionScreen />);
}

describe('More', () => {
  beforeAll(() => setLang('en'));
  beforeEach(() => jest.clearAllMocks());

  it('has language and theme first, then seven pages in their order, and each opens', async () => {
    await render(<MoreScreen />);
    const rows = {
      look: 'Appearance',
      reminders: 'Reminders',
      place: 'Place and prayer times',
      dates: 'Dates and calendar',
      home: 'Home page',
      motion: 'Vibration and motion',
      help: 'Help and about',
    };
    expect(
      screen.getAllByTestId(/^settings-open-/).map((r) => (r.props as { testID: string }).testID)
    ).toEqual(Object.keys(rows).map((s) => `settings-open-${s}`));
    for (const [section, title] of Object.entries(rows)) {
      expect(row(section as SettingsSection)).toHaveAccessibleName(new RegExp(`^${title}: `));
      await fireEvent.press(row(section as SettingsSection));
      expect(mockRouter.push).toHaveBeenLastCalledWith({
        pathname: '/settings/[section]',
        params: { section },
      });
    }
    await screen.unmount();
    for (const [section, title] of Object.entries(rows)) {
      await openSection(section);
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
      await screen.unmount();
    }
  });

  it('ends with About Bustandeen', async () => {
    await render(<MoreScreen />);
    await fireEvent.press(screen.getByTestId('settings-about'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/about');
  });

  it('changes the language in place', async () => {
    await render(<MoreScreen />);
    try {
      await fireEvent.press(screen.getByRole('radio', { name: 'বাংলা' }));
      expect(screen.getByText('প্রতিদিনের')).toBeOnTheScreen();
    } finally {
      await fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    }
  });

  it("opens each tracker's own settings", async () => {
    await render(<MoreScreen />);
    for (const [id, href] of [
      ['salat', '/salat-settings'],
      ['fasting', '/fasting-settings'],
      ['quran', '/quran/settings'],
      ['zikr', '/zikr/settings'],
    ]) {
      await fireEvent.press(screen.getByTestId(`settings-tracker-${id}`));
      expect(mockRouter.push).toHaveBeenLastCalledWith(href);
    }
  });

  it('a page that does not exist leads back to More', async () => {
    await openSection('nothing');
    expect(mockRouter.replace).toHaveBeenCalledWith('/more');
  });

  it('asks only a guest to sign in, and shows who is signed in otherwise', async () => {
    await render(<MoreScreen />);
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeOnTheScreen();
    await screen.unmount();

    const card = 'Your profile and account';
    try {
      for (const status of ['signed_in', 'unverified']) {
        Object.assign(mockAuth, { status, user: { uid: 'u1', email: 'test@example.com' } });
        await render(<MoreScreen />);
        expect(screen.getByRole('button', { name: `test@example.com: ${card}` })).toBeOnTheScreen();
        expect(screen.queryByText('Sign In')).toBeNull();
        await screen.unmount();
      }
      Object.assign(mockAuth, { status: 'signed_in' });
      applyServerProfile('u1', { displayName: 'Amina', gender: null });
      await render(<MoreScreen />);
      expect(screen.getByRole('button', { name: `Amina: ${card}` })).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('settings-sign-in'));
      expect(mockRouter.push).toHaveBeenLastCalledWith('/sign-in');
    } finally {
      Object.assign(mockAuth, { status: 'guest', user: null });
    }
  });

  it('turns every haptic off and on, saved under the web key', async () => {
    await openSection('motion');
    const toggle = screen.getByRole('switch', { name: 'Vibration feedback' });
    await fireEvent.press(toggle);
    expect(hapticsEnabled()).toBe(false);
    expect(kv.getString(PREF_KEYS.vibration)).toBe('0');
    await fireEvent.press(toggle);
    expect(hapticsEnabled()).toBe(true);
    expect(kv.getString(PREF_KEYS.vibration)).toBe('1');
  });

  it('saves the reduce animations choice under the web key', async () => {
    await openSection('motion');
    await fireEvent.press(screen.getByRole('radio', { name: 'On' }));
    expect(uiPrefs.get().reduceMotion).toBe('on');
    expect(kv.getString(PREF_KEYS.reduceMotion)).toBe('on');
    await fireEvent.press(screen.getByRole('radio', { name: 'Auto' }));
    expect(kv.getString(PREF_KEYS.reduceMotion)).toBe('auto');
  });

  it('says each choice on its row in More, and on its own page', async () => {
    await openSection('look');
    await fireEvent.press(screen.getByRole('radio', { name: 'Sand' }));
    expect(screen.getByRole('radio', { name: 'Sand' })).toBeChecked();
    await screen.unmount();

    await openSection('dates');
    await fireEvent.press(screen.getByTestId('settings-day-start'));
    await fireEvent.press(screen.getByTestId('day-start-midnight'));
    expect(
      screen.getByRole('button', { name: 'Tracking day boundary: Midnight' })
    ).toBeOnTheScreen();
    await screen.unmount();

    await render(<MoreScreen />);
    expect(row('look')).toHaveAccessibleName('Appearance: Sand');
    expect(row('dates')).toHaveAccessibleName(/ · Midnight$/);
    await screen.unmount();

    await openSection('look');
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    await screen.unmount();
    await openSection('dates');
    await fireEvent.press(screen.getByTestId('settings-day-start'));
    await fireEvent.press(screen.getByTestId('day-start-fajr'));
    await screen.unmount();

    await openSection('dates');
    await fireEvent.press(screen.getByTestId('settings-hijri'));
    await fireEvent.press(screen.getByTestId('hijri-offset--1'));
    expect(screen.getByTestId('settings-hijri')).toHaveAccessibleName(/−1 day/);
    await fireEvent.press(screen.getByTestId('hijri-auto'));
    expect(screen.getByTestId('settings-hijri')).toHaveAccessibleName(/Automatic/);
  });

  it('has the suhoor, iftar and special day reminders beside those of the prayers', async () => {
    await openSection('reminders');
    await fireEvent.press(screen.getByTestId('settings-prayer-reminders'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/prayer-reminders');
    expect(screen.getByTestId('remind-suhoor-0')).toBeChecked();
    await fireEvent.press(screen.getByTestId('remind-suhoor-30'));
    expect(screen.getByTestId('remind-suhoor-30')).toBeChecked();
    for (const id of ['remind-iftar', 'remind-monThu']) {
      expect(screen.getByTestId(id)).not.toBeChecked();
      await fireEvent.press(screen.getByTestId(id));
      expect(screen.getByTestId(id)).toBeChecked();
    }
  });
});
