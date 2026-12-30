import { loadZoneLookup } from '@bustandeen/core';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { applyServerProfile, keepProfile } from '@/features/auth/profile';
import { useHijriSync, useHijriToday } from '@/features/hijri/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// Automatic follows the moon announcements of the profile's country, then of the place (web `autoHijriCountry`; D65).

const mockAuth: { status: string; verified: boolean; user: { uid: string } | null } = {
  status: 'signed_in',
  verified: true,
  user: { uid: 'u1' },
};
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn(async () => ({ ok: false })) } }));
jest.mock('@/sync/appOutbox', () => ({
  ...jest.requireActual('@/sync/appOutbox'),
  useAppOutbox: () => undefined,
}));

const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
/** Noon in London, 21 December 2026. Umm al-Qura: 12 Rajab 1448; Bangladesh began Rajab a day later. */
const NOON = new Date(Date.UTC(2026, 11, 21, 12));
const LATE_RAJAB = {
  id: 'test-bd-rajab-1448',
  country: 'BD',
  hijriYear: 1448,
  hijriMonth: 7,
  startDate: '2026-12-11',
  effectiveFrom: '2026-12-10',
  offset: -1,
  note: '',
  sourceUrl: 'https://moonsighting.example.org/rajab-1448',
};
function Probe() {
  useHijriSync();
  const { day, month } = useHijriToday(NOON).hijri;
  return <Text testID="today">{`${day}/${month}`}</Text>;
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const show = async () => {
  await render(<Probe />);
  await settle();
};
const country = () => prefStore.getString(PREF_KEYS.hijriCountry);

beforeEach(async () => {
  await loadZoneLookup();
  Object.assign(mockAuth, { status: 'signed_in', user: { uid: 'u1' } });
  savePlace(LONDON);
  prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([LATE_RAJAB]));
});
afterEach(() => {
  clearPlace();
  for (const k of [PREF_KEYS.hijriCountry, PREF_KEYS.moonSighting, PREF_KEYS.profile])
    prefStore.remove(k);
});

it('follows the country of the profile, not of the place', async () => {
  applyServerProfile('u1', { uid: 'u1', country: 'Bangladesh' });
  await show();
  expect(country()).toBe('BD');
  expect(screen.getByTestId('today')).toHaveTextContent('11/7');
});

it('follows the place while the profile has no country, and the new country once it is saved', async () => {
  applyServerProfile('u1', { uid: 'u1' });
  await show();
  expect(country()).toBe('GB');
  expect(screen.getByTestId('today')).toHaveTextContent('12/7');
  await act(async () => keepProfile('u1', { country: 'Bangladesh' }));
  await settle();
  expect(country()).toBe('BD');
  expect(screen.getByTestId('today')).toHaveTextContent('11/7');
  await act(async () => keepProfile('u1', { country: '' }));
  await settle();
  expect(country()).toBe('GB');
});

it('goes back to the place after sign-out, and never takes the country of another account', async () => {
  applyServerProfile('u1', { uid: 'u1', country: 'Bangladesh' });
  Object.assign(mockAuth, { user: { uid: 'u2' } });
  await show();
  expect(country()).toBe('GB');
  await screen.unmount();
  Object.assign(mockAuth, { status: 'signed_out', user: null });
  await show();
  expect(country()).toBe('GB');
  expect(screen.getByTestId('today')).toHaveTextContent('12/7');
});
