import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { applyServerProfile } from '@/features/auth/profile';
import { AboutScreen } from '@/features/settings/screens/AboutScreen';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// About Bustandeen (owner, 2026-12-31), from the website's About page.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));
const mockAuth = { status: 'signed_in', user: { uid: 'u1' } };
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
const mockOpen = jest.fn();
jest.mock('@/platform/openPage', () => ({ openPage: (url: string) => mockOpen(url) }));

afterEach(() => {
  setLang('en');
  prefStore.remove(PREF_KEYS.profile);
});

it('names what the app has, and the hadith with its source', async () => {
  await render(<AboutScreen />);
  expect(screen.getAllByTestId(/^about-\w+(Tracker|Times|Habit|Counter)$/)).toHaveLength(6);
  expect(screen.getByText('Ṣaḥīḥ al-Bukhārī 6464')).toBeOnTheScreen();
  // It does not say that every one was checked: the website's register still has open ones.
  expect(
    screen.getByText(/^The verses and hadith in this app name their source, with the/)
  ).toBeOnTheScreen();
  expect(screen.queryByText(/was checked against/)).toBeNull();
  // Not in the app yet.
  expect(screen.queryByText('Friends')).toBeNull();
  // No tag of the website's texts is left over.
  expect(screen.queryByText(/<\/?\w+>/)).toBeNull();
});

it('does not show Rayhanah to a brother, as on the website', async () => {
  await render(<AboutScreen />);
  expect(screen.getByTestId('about-rayhanah')).toBeOnTheScreen();
  // Its dates are not encrypted on the server, so the page must not say so.
  expect(screen.getByText(/^A private companion for sisters/)).toBeOnTheScreen();
  expect(screen.queryByText(/encrypted/)).toBeNull();
  await screen.unmount();
  applyServerProfile('u1', { uid: 'u1', gender: 'male' });
  await render(<AboutScreen />);
  expect(screen.queryByTestId('about-rayhanah')).toBeNull();
});

it('opens our own pages, the help in the language of the app, and a mail', async () => {
  const mail = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  setLang('bn');
  await render(<AboutScreen />);
  expect(screen.getByText('সহীহ বুখারী ৬৪৬৪')).toBeOnTheScreen();
  for (const id of ['about-references', 'about-privacy', 'about-help'])
    await fireEvent.press(screen.getByTestId(id));
  expect(mockOpen.mock.calls.flat()).toEqual([
    'https://bustandeen.com/references',
    'https://bustandeen.com/privacy',
    'https://bayan.bustandeen.com/bn/home',
  ]);
  await fireEvent.press(screen.getByTestId('about-mail'));
  expect(mail).toHaveBeenCalledWith('mailto:istiak@bustandeen.com');
  mail.mockRestore();
});
