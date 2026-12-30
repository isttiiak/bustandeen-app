import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type { AuthUser } from '@/features/auth/logic/backend';
import { applyServerProfile, genderOf } from '@/features/auth/profile';
import { SignInScreen } from '@/features/auth/screens/SignInScreen';
import * as authModule from '@/features/auth/store';
import { createAuthStore } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { forgetAccountPrefs, PREF_KEYS, prefStore } from '@/lib/prefs';

// Brother or sister: not asked at sign-up, asked once on the account screen after sign-in, and only when the server
// says the account has no answer.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/zikr/components/ZikrAccountCard', () => ({ ZikrAccountCard: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  setSessionProvider: jest.fn(),
  api: { request: (...args: unknown[]) => mockRequest(...args) },
}));

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

const account = (uid: string, method: 'password' | 'google' = 'password'): AuthUser => ({
  uid,
  email: `${uid}@example.com`,
  emailVerified: true,
  methods: [method],
});

/** The account screen of somebody signed in; the server answers the sign-in with `profile`. */
async function open(user: AuthUser, profile: unknown, wait: Promise<void> = Promise.resolve()) {
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        cb(user);
        return () => undefined;
      },
      signIn: async () => undefined,
      signOut: async () => undefined,
      reauthenticate: async () => undefined,
      refresh: async () => null,
      session: async () => null,
    },
    verify: async (uid) => {
      await wait;
      applyServerProfile(uid, profile);
    },
  });
  // Saving asks the app's own store whether it is still this account.
  jest.spyOn(authModule, 'authStore').mockReturnValue(store);
  store.start();
  const view = await render(
    <QueryClientProvider client={new QueryClient()}>
      <SignInScreen store={store} />
    </QueryClientProvider>
  );
  await flush();
  return view;
}
const asked = () => screen.queryByTestId('gender-female') !== null;

beforeEach(() => {
  setLang('en');
  jest.clearAllMocks();
  mockRequest.mockResolvedValue({ ok: true });
  prefStore.remove(PREF_KEYS.profile);
  prefStore.remove(PREF_KEYS.genderSkipped);
});

it.each(['password', 'google'] as const)(
  'asks an account made with %s, saves only that, and does not ask again',
  async (method) => {
    await open(account('u1', method), { uid: 'u1' });
    await fireEvent.press(screen.getByRole('button', { name: 'Sister' }));
    await flush();
    expect(mockRequest).toHaveBeenCalledWith('/user/me', {
      method: 'PATCH',
      body: { gender: 'female' },
      asUid: 'u1',
    });
    expect(genderOf('u1')).toBe('female');
    expect(asked()).toBe(false);
  }
);

it('keeps asking when it could not be saved', async () => {
  mockRequest.mockRejectedValue(new ApiError({ kind: 'network' }));
  await open(account('u1'), { uid: 'u1' });
  await fireEvent.press(screen.getByTestId('gender-male'));
  await flush();
  expect(screen.getByText('Something went wrong. Please try again.')).toBeOnTheScreen();
  expect(genderOf('u1')).toBeNull();
});

it.each([{ gender: 'male' }, { gender: 'prefer_not_say' }, undefined])(
  'does not ask when the server said %p',
  async (profile) => {
    await open(account('u1'), profile);
    expect(asked()).toBe(false);
  }
);

it('waits for the server: what this phone kept from before does not ask', async () => {
  applyServerProfile('u1', { uid: 'u1' });
  let answer: () => void = () => undefined;
  const wait = new Promise<void>((r) => (answer = r));
  await open(account('u1'), { gender: 'female' }, wait);
  expect(asked()).toBe(false);
  answer();
  await flush();
  expect(asked()).toBe(false);
  expect(genderOf('u1')).toBe('female');
});

it('can be skipped: nothing is sent, and it is not asked again, also after a sign-out', async () => {
  const first = await open(account('u1'), { uid: 'u1' });
  await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
  expect(asked()).toBe(false);
  // The page only reads the profile when it opens.
  expect(mockRequest.mock.calls).toEqual([['/user/me', { asUid: 'u1' }]]);
  await first.unmount();

  forgetAccountPrefs('u1');
  const again = await open(account('u1'), { uid: 'u1' });
  expect(asked()).toBe(false);
  await again.unmount();

  // Another account on the same phone still gets its question.
  await open(account('u2'), { uid: 'u2' });
  expect(asked()).toBe(true);
});

it.each([
  ['en', 'Skip'],
  ['bn', 'এড়িয়ে যান'],
] as const)('says nothing of Rayhanah (%s)', async (lang, skip) => {
  setLang(lang);
  await open(account('u1'), { uid: 'u1' });
  expect(screen.getByRole('button', { name: skip })).toBeOnTheScreen();
  expect(screen.queryByText(/Rayhanah|রায়হানাহ/)).toBeNull();
});
