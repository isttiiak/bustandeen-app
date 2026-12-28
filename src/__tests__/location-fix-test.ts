import * as Location from 'expo-location';

import { getOneFix } from '@/platform/location';

// "Use my location" worked once and then failed indoors (owner's phone test, 2026-12-28): the place the phone knew within the
// hour is used when no new fix comes.

jest.mock('expo-location', () => ({
  PermissionStatus: { GRANTED: 'granted' },
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  enableNetworkProviderAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));
const phone = jest.mocked(Location);
const at = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } }) as never;

beforeEach(() => {
  jest.useFakeTimers();
  phone.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
  phone.hasServicesEnabledAsync.mockResolvedValue(true);
  phone.enableNetworkProviderAsync.mockReset().mockResolvedValue(undefined);
  phone.getLastKnownPositionAsync.mockReset().mockResolvedValue(null);
});
afterEach(() => jest.useRealTimers());

it('takes a new fix when one comes, and asks for nothing older', async () => {
  phone.getCurrentPositionAsync.mockResolvedValue(at(23.8, 90.4));
  expect(await getOneFix()).toEqual({ kind: 'ok', latitude: 23.8, longitude: 90.4 });
  expect(phone.getLastKnownPositionAsync).not.toHaveBeenCalled();
});

it.each([
  ['no fix within ten seconds', () => new Promise<never>(() => undefined)],
  ['the phone cannot give one', () => Promise.reject(new Error('unavailable'))],
])('%s: the last known place, at most an hour old', async (_, now) => {
  phone.getCurrentPositionAsync.mockImplementation(now);
  phone.getLastKnownPositionAsync.mockResolvedValue(at(22.3, 91.8));
  const fix = getOneFix();
  await jest.advanceTimersByTimeAsync(10_000);
  expect(await fix).toEqual({ kind: 'ok', latitude: 22.3, longitude: 91.8 });
  expect(phone.getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 3_600_000 });
});

it('says so when neither is there, and never looks without permission', async () => {
  phone.getCurrentPositionAsync.mockRejectedValue(new Error('unavailable'));
  expect(await getOneFix()).toEqual({ kind: 'failed' });
  phone.getLastKnownPositionAsync.mockClear();
  phone.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);
  expect(await getOneFix()).toEqual({ kind: 'denied' });
  expect(phone.getLastKnownPositionAsync).not.toHaveBeenCalled();
});

it('the settings question is asked once, before the search, and never by the search itself', async () => {
  phone.getCurrentPositionAsync.mockResolvedValue(at(23.8, 90.4));
  await getOneFix();
  expect(phone.enableNetworkProviderAsync).toHaveBeenCalledTimes(1);
  expect(phone.getCurrentPositionAsync).toHaveBeenLastCalledWith(
    expect.objectContaining({ mayShowUserSettingsDialog: false })
  );
});

it('a slow yes to the settings question does not use up the ten seconds', async () => {
  phone.enableNetworkProviderAsync.mockImplementation(
    () => new Promise((res) => setTimeout(res, 30_000))
  );
  phone.getCurrentPositionAsync.mockImplementation(
    () => new Promise((res) => setTimeout(() => res(at(23.8, 90.4)), 5_000))
  );
  const fix = getOneFix();
  await jest.advanceTimersByTimeAsync(35_000);
  expect(await fix).toEqual({ kind: 'ok', latitude: 23.8, longitude: 90.4 });
});

it('a no with location on still searches', async () => {
  phone.enableNetworkProviderAsync.mockRejectedValue(new Error('no'));
  phone.getCurrentPositionAsync.mockResolvedValue(at(23.8, 90.4));
  expect(await getOneFix()).toEqual({ kind: 'ok', latitude: 23.8, longitude: 90.4 });
});

it('a no with location off: the last known place, and no search', async () => {
  phone.hasServicesEnabledAsync.mockResolvedValue(false);
  phone.enableNetworkProviderAsync.mockRejectedValue(new Error('no'));
  phone.getCurrentPositionAsync.mockClear();
  expect(await getOneFix()).toEqual({ kind: 'failed' });
  expect(phone.getCurrentPositionAsync).not.toHaveBeenCalled();
});
