import { act, render, screen } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';

import { PROFILE_AGAIN_MS, useProfileRefresh } from '@/features/auth/hooks/useProfileRefresh';
import { applyServerProfile, genderOf, useAccountName } from '@/features/auth/profile';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// Phone test of build 012: the Rayhanah page greeted her with the Google account's name, not the name of the profile, which is
// what the website shows. And a change on the website reached the app only at its next start.

const mockAuth: {
  status: string;
  verified: boolean;
  user: { uid: string; name: string | null } | null;
} = { status: 'signed_in', verified: true, user: null };
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth }),
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: jest.fn() },
}));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };
jest.mock('@/features/hijri/store', () => ({ syncHijriFromServer: jest.fn(async () => {}) }));
jest.mock('@/features/settings/dayStart', () => ({
  syncDayStartFromServer: jest.fn(async () => {}),
}));

function Name() {
  useProfileRefresh();
  return <Text>{useAccountName() ?? 'nobody'}</Text>;
}

beforeEach(() => {
  prefStore.remove(PREF_KEYS.profile);
  Object.assign(mockAuth, {
    status: 'signed_in',
    verified: true,
    user: { uid: 'u1', name: 'Google Name' },
  });
  api.request.mockReset();
});

it('the name of the profile comes before the name of the sign-in', async () => {
  await render(<Name />);
  expect(screen.getByText('Google Name')).toBeTruthy();
  await act(async () =>
    applyServerProfile('u1', { displayName: ' Profile Name ', gender: 'female' })
  );
  expect(screen.getByText('Profile Name')).toBeTruthy();
});

it('saving only a gender keeps the name; another account never gets it', async () => {
  applyServerProfile('u1', { displayName: 'Profile Name' });
  applyServerProfile('u1', { gender: 'female' });
  expect(genderOf('u1')).toBe('female');
  mockAuth.user = { uid: 'u1', name: null };
  await render(<Name />);
  expect(screen.getByText('Profile Name')).toBeTruthy();
  await act(async () => applyServerProfile('u2', { gender: 'male' }));
  expect(screen.getByText('nobody')).toBeTruthy();
});

it('a name removed on the website falls back to the sign-in, and a guest has none', async () => {
  applyServerProfile('u1', { displayName: 'Profile Name' });
  applyServerProfile('u1', { displayName: '' });
  const { unmount } = await render(<Name />);
  expect(screen.getByText('Google Name')).toBeTruthy();
  await unmount();
  Object.assign(mockAuth, { status: 'guest', user: null });
  await render(<Name />);
  expect(screen.getByText('nobody')).toBeTruthy();
});

describe('on return to the app', () => {
  let back: () => Promise<void>;
  let clock: jest.SpyInstance;
  beforeEach(() => {
    let time = 1_000_000;
    clock = jest.spyOn(Date, 'now').mockImplementation(() => time);
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: never) => {
      listeners.push(l);
      return { remove: () => {} };
    }) as never);
    back = () =>
      act(async () => {
        time += PROFILE_AGAIN_MS;
        listeners.forEach((l) => l('active'));
      });
  });
  afterEach(() => {
    clock.mockRestore();
    jest.restoreAllMocks();
  });

  it('a name changed on the website is shown', async () => {
    api.request.mockResolvedValue({ user: { displayName: 'New Name', gender: 'female' } });
    await render(<Name />);
    await back();
    expect(api.request).toHaveBeenCalledWith('/user/me', { asUid: 'u1' });
    expect(screen.getByText('New Name')).toBeTruthy();
  });

  it('an answer that comes after a sign-out is not kept', async () => {
    let answer: (v: unknown) => void = () => {};
    api.request.mockImplementation(() => new Promise((r) => (answer = r)));
    await render(<Name />);
    await back();
    Object.assign(mockAuth, { status: 'guest', user: null });
    await act(async () => answer({ user: { displayName: 'New Name' } }));
    expect(prefStore.getString(PREF_KEYS.profile)).toBeUndefined();
  });

  it('asks nothing for a guest', async () => {
    Object.assign(mockAuth, { status: 'guest', user: null });
    await render(<Name />);
    await back();
    expect(api.request).not.toHaveBeenCalled();
  });
});
