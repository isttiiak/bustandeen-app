import { loadZoneLookup } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AutoOfferCard } from '@/features/hijri/components/AutoOfferCard';
import { applyHijriChoice, readHijriChoice } from '@/features/hijri/logic/inputs';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { ToastProvider } from '@/ui/Overlays';

// Home's offer to go back to Automatic. Dhaka, Bangladesh's Ramadan 1448 from 2027-02-09, a day after Umm al-Qura.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/auth/store', () => ({
  useAuth: () => ({ status: 'signed_out' }),
  authStore: () => ({ get: () => ({ status: 'signed_out' }), subscribe: () => () => true }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const rec = (hijriMonth: number, startDate: string) => ({
  country: 'BD',
  hijriYear: 1448,
  hijriMonth,
  startDate,
});
const records = (...r: object[]) => {
  prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
  prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify(r));
};
/** An instant on `day` at Dhaka's clock. */
const dhaka = (day: string, h: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + (h - 6) * 3.6e6);
const show = (day: string, h = 13) =>
  render(
    <ToastProvider>
      <AutoOfferCard now={dhaka(day, h)} />
    </ToastProvider>
  );
const card = () => screen.queryByTestId('home-hijri-offer');

beforeEach(async () => {
  await act(async () => setLang('en'));
  savePlace(DHAKA);
  await loadZoneLookup();
  records(rec(9, '2027-02-09'));
  applyHijriChoice(prefStore, 0);
});
afterEach(() => {
  clearPlace();
  for (const k of [
    PREF_KEYS.hijriCountry,
    PREF_KEYS.moonSighting,
    PREF_KEYS.hijriOffset,
    PREF_KEYS.hijriManual,
    PREF_KEYS.hijriOfferClosed,
  ])
    prefStore.remove(k);
});

it('comes at Maghrib on the 29th of Shaʿbān, not before', async () => {
  await show('2027-02-07', 13);
  expect(card()).toBeNull();
  await screen.unmount();
  await show('2027-02-07', 19);
  expect(card()).toHaveTextContent(/Bangladesh: 30 Sha'bān 1448 AHYour setting: 1 Ramaḍān 1448 AH/);
});

it('Use Automatic goes back to it, says so, and the card is gone', async () => {
  await show('2027-02-09');
  expect(card()).toHaveTextContent(/Bangladesh: 1 Ramaḍān 1448 AHYour setting: 2 Ramaḍān/);
  await fireEvent.press(screen.getByRole('button', { name: 'Use Automatic' }));
  expect(readHijriChoice(prefStore)).toBeNull();
  expect(card()).toBeNull();
  expect(
    screen.getByText("Your Hijri date now follows Bangladesh's announcements.")
  ).toBeOnTheScreen();
});

it('the cross keeps the own setting and hides it for this month only', async () => {
  await show('2027-02-09');
  await fireEvent.press(screen.getByRole('button', { name: 'Close, and keep my setting' }));
  expect(readHijriChoice(prefStore)).toBe(0);
  expect(card()).toBeNull();
  await screen.unmount();
  await show('2027-02-10');
  expect(card()).toBeNull();
  await screen.unmount();
  await show('2027-03-10');
  expect(card()).not.toBeNull();
});

it('never calls an unannounced day plain Eid', async () => {
  await show('2027-03-10');
  expect(card()).toHaveTextContent(
    /Bangladesh: 30 Ramaḍān or 1 Shawwāl 1448 AHYour setting: 1 or 2 Shawwāl 1448 AH/
  );
});

it('is not there on Automatic, nor in an ordinary week', async () => {
  await show('2027-02-20');
  expect(card()).toBeNull();
  await screen.unmount();
  applyHijriChoice(prefStore, null);
  await show('2027-02-09');
  expect(card()).toBeNull();
});

it('reads in Bangla', async () => {
  await act(async () => setLang('bn'));
  await show('2027-02-09');
  expect(card()).toHaveTextContent(/আপনার হিজরি তারিখ বাংলাদেশ-এর সাথে মিলছে না/);
  expect(card()).toHaveTextContent(
    /বাংলাদেশ: ১ রমজান ১৪৪৮ হিজরি\s*আপনার সেটিং: ২ রমজান ১৪৪৮ হিজরি/
  );
});
