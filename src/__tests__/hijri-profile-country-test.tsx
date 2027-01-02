import { loadZoneLookup, resetZoneLookupForTests } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { verifyAccount } from '@/features/auth/api/verify';
import { applyServerProfile, keepProfile } from '@/features/auth/profile';
import { CountryChoice, CountryChoiceCard } from '@/features/hijri/components/CountryChoice';
import { chooseHijri, syncHijriCountry, useHijriSync, useHijriToday } from '@/features/hijri/store';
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
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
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
  for (const k of [
    PREF_KEYS.hijriCountry,
    PREF_KEYS.moonSighting,
    PREF_KEYS.profile,
    PREF_KEYS.hijriFollow,
    PREF_KEYS.hijriOffset,
    PREF_KEYS.hijriManual,
  ])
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

it('keeps the country through a start: the answer to a sign-in leaves it out (`/auth/verify`)', async () => {
  const signedInAs = { uid: 'u1', gender: 'male', onboardingRequired: false, onboardedAt: null };
  applyServerProfile('u1', { ...signedInAs, country: 'Bangladesh', createdAt: '2026-01-01' });
  applyServerProfile('u1', signedInAs);
  await show();
  expect(country()).toBe('BD');
  // The whole profile without a country: it was taken away on the website.
  await act(async () => applyServerProfile('u1', { ...signedInAs, createdAt: '2026-01-01' }));
  await settle();
  expect(country()).toBe('GB');
});

it('reads the country right after a sign-in, and not for somebody who has left', async () => {
  const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };
  const answers: Record<string, unknown> = {
    '/auth/verify': { ok: true, user: { uid: 'u1', gender: 'male' } },
    '/user/me': {
      ok: true,
      user: { uid: 'u1', gender: 'male', country: 'Bangladesh', createdAt: '2026-01-01' },
    },
  };
  api.request.mockImplementation(async (path: string) => answers[path]);
  await show();
  expect(country()).toBe('GB');
  let here = false;
  await act(async () => void (await verifyAccount('u1', () => here)));
  await settle();
  expect(country()).toBe('GB');
  here = true;
  await act(async () => void (await verifyAccount('u1', () => here)));
  await settle();
  expect(country()).toBe('BD');
  api.request.mockImplementation(async () => ({ ok: false }));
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

describe('in London, with Bangladesh in the profile (G5)', () => {
  const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
  const home = () => screen.queryByTestId('home-hijri-country');
  const open = async () => {
    await render(
      <>
        <Probe />
        <CountryChoiceCard />
        <CountryChoice />
      </>
    );
    await settle();
  };
  const tap = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  beforeEach(() => applyServerProfile('u1', { uid: 'u1', country: 'Bangladesh' }));

  it('asks once; one tap follows the country they are in, and it is kept', async () => {
    await open();
    expect(
      screen.getByText(
        'Your profile says Bangladesh, and your saved place is in the United Kingdom. Ramadan and both Eids follow this choice too.'
      )
    ).toBeTruthy();
    // Until the tap nothing changes.
    expect(country()).toBe('BD');
    expect(screen.getByTestId('hijri-country-profile')).toBeSelected();
    await tap('home-hijri-country-place');
    expect(country()).toBe('GB');
    expect(screen.getByTestId('today')).toHaveTextContent('12/7');
    expect(home()).toBeNull();
    await screen.unmount();
    await open();
    expect(home()).toBeNull();
    expect(country()).toBe('GB');
  });

  it('keeps the profile on the other answer, and the setting changes it later', async () => {
    await open();
    await tap('home-hijri-country-profile');
    expect(home()).toBeNull();
    expect(country()).toBe('BD');
    await tap('hijri-country-place');
    expect(country()).toBe('GB');
    await tap('hijri-country-profile');
    expect(country()).toBe('BD');
    expect(screen.getByTestId('today')).toHaveTextContent('11/7');
  });

  it('follows the profile again at home, asks nothing there, and knows the answer on the next journey', async () => {
    await open();
    await tap('home-hijri-country-place');
    await act(async () => savePlace(DHAKA));
    await settle();
    expect(country()).toBe('BD');
    expect(home()).toBeNull();
    expect(screen.queryByTestId('hijri-country')).toBeNull();
    await act(async () => savePlace(LONDON));
    await settle();
    expect(country()).toBe('GB');
    expect(home()).toBeNull();
  });

  it('does not ask on a setting of their own, nor a guest', async () => {
    chooseHijri(0);
    await open();
    expect(home()).toBeNull();
    await screen.unmount();
    chooseHijri(null);
    Object.assign(mockAuth, { status: 'signed_out', user: null });
    await open();
    expect(home()).toBeNull();
  });

  it('an answer survives a start before the map of the zones has loaded', async () => {
    await open();
    await tap('home-hijri-country-place');
    resetZoneLookupForTests();
    syncHijriCountry('Bangladesh');
    expect(country()).toBe('GB');
  });

  it('a broken or foreign stored answer counts as none', async () => {
    for (const raw of ['{', '[]', '{"BD-GB":"moon"}', '{"BD-SA":"place"}']) {
      prefStore.setString(PREF_KEYS.hijriFollow, raw);
      await open();
      expect(home()).toBeTruthy();
      expect(country()).toBe('BD');
      await screen.unmount();
    }
  });
});
