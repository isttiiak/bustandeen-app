import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { applyServerProfile, genderOf } from '@/features/auth/profile';
import { ProfileScreen } from '@/features/auth/screens/ProfileScreen';
import type { AuthStore } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { ToastProvider } from '@/ui/Overlays';

// The profile page (owner, 2026-12-30): the same name and gender as on the website, and what is saved with the account.

const USER = { uid: 'u1', email: 'a@example.com', emailVerified: true };
const mockAuth = { status: 'signed_in', verified: true, user: { uid: 'u1' } as { uid: string } };
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: jest.fn() },
}));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };
let mockLeft: { zikrCounts: number; changes: number; total: number; refusedZikr: boolean } | null;
let mockHeard: () => void = () => undefined;
jest.mock('@/features/auth/signOutSync', () => ({
  appSignOutSync: {
    summarise: async () => {
      if (!mockLeft) throw new Error('storage');
      return mockLeft;
    },
  },
}));
jest.mock('@/features/hijri/store', () => ({ syncHijriFromServer: jest.fn(async () => {}) }));
jest.mock('@/features/settings/dayStart', () => ({
  syncDayStartFromServer: jest.fn(async () => {}),
}));
jest.mock('@/sync/appOutbox', () => ({
  ...jest.requireActual('@/sync/appOutbox'),
  subscribeAppOutbox: (l: () => void) => {
    mockHeard = l;
    return () => undefined;
  },
}));
jest.mock('@/features/zikr/sync', () => ({
  ...jest.requireActual('@/features/zikr/sync'),
  useZikrSyncState: () => ({ guestOffer: 0, refused: 0 }),
}));

const store = { get: () => mockAuth } as unknown as AuthStore;
const saves = () =>
  api.request.mock.calls.filter(([, o]) => (o as { method?: string }).method === 'PATCH');
const NOTHING = { zikrCounts: 0, changes: 0, total: 0, refusedZikr: false };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
let client: QueryClient;
async function open() {
  await render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <ProfileScreen store={store} user={USER} verified />
      </ToastProvider>
    </QueryClientProvider>
  );
  await settle();
}
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};

beforeEach(() => {
  setLang('en');
  client = new QueryClient();
  mockLeft = NOTHING;
  mockPush.mockClear();
  api.request.mockReset().mockResolvedValue({ ok: true });
  prefStore.remove(PREF_KEYS.profile);
  applyServerProfile('u1', {
    displayName: 'Amina',
    gender: 'female',
    createdAt: '2026-03-14T10:00:00.000Z',
  });
});
afterEach(() => client.clear());

it('says who it is and since when; a later answer without the date keeps it', async () => {
  applyServerProfile('u1', { gender: 'female' });
  await open();
  expect(screen.getByText('With Bustandeen since March 2026')).toBeTruthy();
  expect(screen.getByTestId('profile-name')).toHaveAccessibleName('Name: Amina');
  expect(screen.getByTestId('profile-gender')).toHaveAccessibleName('Gender: Sister');
});

it('reads the profile again when it opens: a change on the website, and the day it began', async () => {
  prefStore.remove(PREF_KEYS.profile);
  applyServerProfile('u1', { displayName: 'Amina', gender: 'female' }); // a sign-in's answer has no date
  api.request.mockResolvedValue({
    ok: true,
    user: { displayName: 'Amrin', gender: 'female', createdAt: '2026-05-02T10:00:00.000Z' },
  });
  await open();
  expect(api.request).toHaveBeenCalledWith('/user/me', { asUid: 'u1' });
  expect(screen.getByText('With Bustandeen since May 2026')).toBeTruthy();
  expect(screen.getByTestId('profile-name')).toHaveAccessibleName('Name: Amrin');
});

it('a slow answer never puts the old name back over one saved here', async () => {
  let answer: (v: unknown) => void = () => undefined;
  api.request.mockReturnValueOnce(new Promise((r) => (answer = r)));
  await open();
  await press('profile-name');
  await fireEvent.changeText(screen.getByTestId('profile-name-input'), 'Amrin');
  await press('profile-name-save');
  await act(async () => answer({ ok: true, user: { displayName: 'Amina', gender: 'female' } }));
  await settle();
  expect(screen.getByTestId('profile-name')).toHaveAccessibleName('Name: Amrin');
});

it('saves a new name to the account and shows it at once', async () => {
  await open();
  await press('profile-name');
  await fireEvent.changeText(screen.getByTestId('profile-name-input'), '  Amrin ');
  await press('profile-name-save');
  expect(api.request).toHaveBeenCalledWith('/user/me', {
    method: 'PATCH',
    body: { displayName: 'Amrin' },
    asUid: 'u1',
  });
  expect(screen.getByTestId('profile-name')).toHaveAccessibleName('Name: Amrin');
  expect(genderOf('u1')).toBe('female');
  expect(screen.queryByTestId('profile-name-input')).toBeNull();
});

it('an empty name is not sent; offline it says so and the old name stays', async () => {
  await open();
  await press('profile-name');
  await fireEvent.changeText(screen.getByTestId('profile-name-input'), '   ');
  await press('profile-name-save');
  expect(saves()).toEqual([]);
  api.request.mockRejectedValue(new ApiError({ kind: 'network' }));
  await fireEvent.changeText(screen.getByTestId('profile-name-input'), 'Amrin');
  await press('profile-name-save');
  expect(screen.getByText('Could not save. Check your connection and try again.')).toBeTruthy();
  expect(screen.getByTestId('profile-name')).toHaveAccessibleName('Name: Amina');
});

it('a name saved after the account changed is not kept for the new one', async () => {
  await open();
  let answer: (v: unknown) => void = () => undefined;
  api.request.mockReturnValue(new Promise((r) => (answer = r)));
  await press('profile-name');
  await fireEvent.changeText(screen.getByTestId('profile-name-input'), 'Amrin');
  await press('profile-name-save');
  mockAuth.user = { uid: 'u2' };
  applyServerProfile('u2', { displayName: 'Other' });
  await act(async () => answer({ ok: true }));
  mockAuth.user = { uid: 'u1' };
  expect(JSON.parse(prefStore.getString(PREF_KEYS.profile) ?? '{}')).toMatchObject({
    uid: 'u2',
    name: 'Other',
  });
});

it('the gender can be changed', async () => {
  await open();
  await press('profile-gender');
  await press('profile-gender-male');
  expect(api.request).toHaveBeenCalledWith(
    '/user/me',
    expect.objectContaining({ method: 'PATCH' })
  );
  expect(genderOf('u1')).toBe('male');
});

it('says what is saved, what still waits, and claims nothing when it cannot be read', async () => {
  await open();
  expect(screen.getByText('Everything is saved')).toBeTruthy();
  mockLeft = { ...NOTHING, changes: 2, total: 2 };
  await act(async () => mockHeard());
  expect(screen.queryByText('Everything is saved')).toBeNull();
  expect(screen.getByText(/^Not saved yet: 2 /)).toBeTruthy();
  mockLeft = null;
  await act(async () => mockHeard());
  expect(screen.queryByText(/saved/i, { exact: false })).toBeTruthy(); // only the heading
  expect(screen.queryByText(/^Not saved yet/)).toBeNull();
});

it('deleting the account is a page of its own', async () => {
  await open();
  await press('delete-account');
  expect(mockPush).toHaveBeenCalledWith('/delete-account');
});
