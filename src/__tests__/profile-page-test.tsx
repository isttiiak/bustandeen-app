import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { applyServerProfile, genderOf } from '@/features/auth/profile';
import { birthDateOf } from '@/features/auth/logic/birthDate';
import { ProfileScreen } from '@/features/auth/screens/ProfileScreen';
import type { AuthStore } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { clearPlace, savePlace } from '@/features/place/store';
import { setCacheOwner } from '@/lib/query';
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

describe('the rest of the profile, as on the website', () => {
  const USER_ROW = {
    uid: 'u1',
    displayName: 'Amina',
    gender: 'female',
    birthDate: '1998-03-14T00:00:00.000Z',
    occupation: 'Teacher',
    country: 'Bangladesh',
    city: 'Dhaka',
    avatarId: 'dome',
    emailUpdates: true,
    totalCount: 12345,
  };
  const answer = (user: object = USER_ROW) =>
    api.request.mockImplementation(async (path: string, o?: { method?: string }) => {
      if (o?.method === 'PATCH') return { ok: true };
      return path === '/analytics/streak'
        ? { ok: true, streak: { currentStreak: 2, longestStreak: 21 } }
        : { ok: true, user };
    });
  const sent = () => saves().map(([, o]) => (o as { body: unknown }).body);
  beforeEach(() => {
    setCacheOwner('u1');
    answer();
  });
  afterEach(() => setCacheOwner(null));

  it('shows what the account has, and says what is not set', async () => {
    await open();
    expect(screen.getByTestId('profile-birthDate')).toHaveAccessibleName(
      /^Birth date: .*14.*1998|^Birth date: .*March 14, 1998/
    );
    expect(screen.getByTestId('profile-occupation')).toHaveAccessibleName('Occupation: Teacher');
    expect(screen.getByTestId('profile-bio')).toHaveAccessibleName('About me: Not set');
    expect(screen.getByTestId('profile-country')).toHaveAccessibleName('Country: Bangladesh');
    expect(screen.getByTestId('profile-city')).toHaveAccessibleName('City: Dhaka');
    expect(screen.getByTestId('profile-total-zikr')).toHaveTextContent(/12,345/);
    expect(screen.getByTestId('profile-best-streak')).toHaveTextContent(/21 days/);
  });

  it('saves one text alone, and an emptied one is removed', async () => {
    await open();
    await press('profile-occupation');
    await fireEvent.changeText(screen.getByTestId('profile-occupation-input'), ' ');
    await press('profile-occupation-save');
    expect(sent()).toEqual([{ occupation: '' }]);
    expect(screen.getByTestId('profile-occupation')).toHaveAccessibleName('Occupation: Not set');
    expect(screen.queryByTestId('profile-occupation-input')).toBeNull();
  });

  it('takes a birth date in numbers, and only one that has been', async () => {
    await open();
    await press('profile-birthDate');
    await fireEvent.changeText(screen.getByTestId('profile-birth-day'), '31');
    await fireEvent.changeText(screen.getByTestId('profile-birth-month'), '2');
    expect(screen.getByText('This is not a date that has been.')).toBeTruthy();
    await press('profile-birth-save');
    expect(sent()).toEqual([]);
    await fireEvent.changeText(screen.getByTestId('profile-birth-day'), '২৮');
    await press('profile-birth-save');
    expect(sent()).toEqual([{ birthDate: '1998-02-28' }]);
    await press('profile-birthDate');
    await press('profile-birth-remove');
    expect(sent()[1]).toEqual({ birthDate: null });
    expect(screen.getByTestId('profile-birthDate')).toHaveAccessibleName('Birth date: Not set');
  });

  it('another country takes the city away and is known to the Hijri date', async () => {
    await open();
    await press('profile-country');
    await press('profile-country-Turkey');
    expect(sent()).toEqual([{ country: 'Turkey', city: '' }]);
    expect(screen.getByTestId('profile-city')).toHaveAccessibleName('City: Not set');
    expect(JSON.parse(prefStore.getString(PREF_KEYS.profile) ?? '{}')).toMatchObject({
      country: 'Turkey',
      avatar: 'dome',
      name: 'Amina',
    });
  });

  it('lists the country of the place first', async () => {
    savePlace({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' });
    await open();
    await press('profile-country');
    const ids = screen
      .getAllByTestId(/^profile-country-/)
      .map((r) => (r.props as { testID: string }).testID);
    expect(ids.slice(0, 2)).toEqual(['profile-country-none', 'profile-country-Bangladesh']);
    // Every one by its name, never by its code.
    expect(screen.queryByText(/^[A-Z]{2}$/)).toBeNull();
    clearPlace();
  });

  it('keeps only the picture and the country outside the encrypted cache', async () => {
    await open();
    const kept = prefStore.getString(PREF_KEYS.profile) ?? '';
    expect(JSON.parse(kept)).toMatchObject({ avatar: 'dome', country: 'Bangladesh' });
    expect(kept).not.toMatch(/1998|Teacher|Dhaka/);
  });

  it('chooses a picture, and says that it replaces a photo of the website', async () => {
    answer({ ...USER_ROW, avatarId: undefined, photoUrl: 'https://example.com/a.jpg' });
    await open();
    await press('profile-picture');
    expect(screen.getByText(/takes the place of your photo/)).toBeTruthy();
    expect(screen.queryByTestId('profile-avatar-none')).toBeNull();
    await press('profile-avatar-lantern');
    expect(sent()).toEqual([{ avatarId: 'lantern' }]);
    await press('profile-picture');
    expect(screen.getByTestId('profile-avatar-lantern')).toBeSelected();
    expect(screen.queryByText(/takes the place of your photo/)).toBeNull();
    await press('profile-avatar-none');
    expect(sent()[1]).toEqual({ avatarId: null });
  });

  it('turns our emails off; a failure says so and changes nothing', async () => {
    await open();
    await press('profile-email-updates');
    expect(sent()).toEqual([{ emailUpdates: false }]);
    expect(screen.getByTestId('profile-email-updates')).not.toBeChecked();
    api.request.mockRejectedValue(new ApiError({ kind: 'network' }));
    await press('profile-email-updates');
    expect(screen.getByTestId('profile-email-updates')).not.toBeChecked();
    expect(screen.getByText('Could not save. Check your connection and try again.')).toBeTruthy();
  });

  it('that cannot be read is not shown as empty, and can be asked for again', async () => {
    client.setDefaultOptions({ queries: { retry: false } });
    api.request.mockRejectedValue(new ApiError({ kind: 'network' }));
    await open();
    expect(screen.getByTestId('profile-country')).toHaveTextContent(/-$/);
    answer();
    await press('profile-retry');
    expect(screen.getByTestId('profile-country')).toHaveAccessibleName('Country: Bangladesh');
  });
});

it('a birth date is a real day, not after today, in any digits', () => {
  const on = (day: string, month: string, year: string) =>
    birthDateOf({ day, month, year }, '2027-01-04');
  expect(on('29', '2', '2024')).toBe('2024-02-29');
  expect(on('29', '2', '2023')).toBeNull();
  expect(on('৪', '১', '২০২৭')).toBe('2027-01-04');
  expect(on('5', '1', '2027')).toBeNull();
  expect(on('1', '1', '1899')).toBeNull();
  expect(on('', '1', '2000')).toBeNull();
  expect(on('1', '13', '2000')).toBeNull();
});
