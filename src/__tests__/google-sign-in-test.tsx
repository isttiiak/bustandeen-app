import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import type { AuthUser, GoogleBackend } from '@/features/auth/logic/backend';
import { emailDraft } from '@/features/auth/logic/draft';
import { applyServerProfile, genderOf } from '@/features/auth/profile';
import { SignInScreen } from '@/features/auth/screens/SignInScreen';
import { SignUpScreen } from '@/features/auth/screens/SignUpScreen';
import * as authModule from '@/features/auth/store';
import { createAuthStore } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { forgetGoogleChoice, googleBackend } from '@/platform/googleSignIn';

// Google sign-in (P2-11a, D44): what the app does with each answer of Google's sheet, and the account it makes.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/zikr/components/ZikrAccountCard', () => ({ ZikrAccountCard: () => null }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text>,
  };
});
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  setSessionProvider: jest.fn(),
  api: { request: (...args: unknown[]) => mockRequest(...args) },
}));
const mockModule = { isConfigured: jest.fn(), getIdToken: jest.fn(), clearState: jest.fn() };
jest.mock('../../modules/bustan-google', () => ({
  __esModule: true,
  get default() {
    return mockModule;
  },
}));
const mockUser = { uid: 'u1' };
const mockFirebase = {
  signIn: jest.fn(async (..._: unknown[]) => undefined),
  reauth: jest.fn(async (..._: unknown[]) => undefined),
  token: jest.fn(async (..._: unknown[]) => 'new'),
};
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: mockUser }),
  GoogleAuthProvider: { credential: (t: string) => `google:${t}` },
  signInWithCredential: (_: unknown, c: unknown) => mockFirebase.signIn(c),
  reauthenticateWithCredential: (...a: unknown[]) => mockFirebase.reauth(...a),
  getIdToken: (...a: unknown[]) => mockFirebase.token(...a),
}));

const coded = (code: string) => Object.assign(new Error('x'), { code });
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const google: AuthUser = {
  uid: 'u1',
  email: 'a@example.com',
  emailVerified: true,
  methods: ['google'],
};

beforeEach(() => {
  setLang('en');
  emailDraft.set('');
  jest.clearAllMocks();
  mockModule.isConfigured.mockReturnValue(true);
  mockModule.getIdToken.mockResolvedValue('tok');
  mockModule.clearState.mockResolvedValue(undefined);
  mockRequest.mockResolvedValue({ ok: true });
});

describe('the platform part', () => {
  it('gives Google’s token to Firebase and to nothing else', async () => {
    expect(await googleBackend()?.signIn()).toBe(true);
    expect(mockFirebase.signIn).toHaveBeenCalledWith('google:tok');
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('does nothing when the sheet was closed', async () => {
    mockModule.getIdToken.mockResolvedValue(null);
    expect(await googleBackend()?.signIn()).toBe(false);
    expect(await googleBackend()?.reauthenticate()).toBe(false);
    expect(mockFirebase.signIn).not.toHaveBeenCalled();
    expect(mockFirebase.reauth).not.toHaveBeenCalled();
  });

  it('gets a new token after verifying again: the server reads the time from it', async () => {
    expect(await googleBackend()?.reauthenticate()).toBe(true);
    expect(mockFirebase.reauth).toHaveBeenCalledWith(mockUser, 'google:tok');
    expect(mockFirebase.token).toHaveBeenCalledWith(mockUser, true);
  });

  it('is not offered by a build without the web client id', () => {
    mockModule.isConfigured.mockReturnValue(false);
    expect(googleBackend()).toBeUndefined();
  });

  it('a sign-out does not fail when Google cannot forget the choice', async () => {
    mockModule.clearState.mockRejectedValue(coded('x'));
    await expect(forgetGoogleChoice()).resolves.toBeUndefined();
  });
});

function setup(signIn?: GoogleBackend['signIn'], user: AuthUser | null = null) {
  let push: (u: AuthUser | null) => void = () => undefined;
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        push = cb;
        cb(user);
        return () => undefined;
      },
      signIn: async () => undefined,
      signOut: async () => push(null),
      reauthenticate: async () => undefined,
      refresh: async () => null,
      session: async () => null,
      google: signIn && { signIn, reauthenticate: async () => true },
    },
    verify: async () => ({}),
  });
  store.start();
  return { store, push: (u: AuthUser | null) => push(u) };
}
const show = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('the button', () => {
  it('is not there where Google cannot be used', async () => {
    const { store } = setup();
    await show(<SignInScreen store={store} />);
    expect(screen.queryByTestId('sign-in-google')).toBeNull();
    expect(screen.queryByText('or continue with email')).toBeNull();
    expect(screen.getByTestId('sign-in-submit')).toBeOnTheScreen();
  });

  it('signs in, and leaves nothing typed for the next person', async () => {
    const t = setup(async () => {
      t.push(google);
      return true;
    });
    await show(<SignInScreen store={t.store} />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), 'typed@example.com');
    await fireEvent.press(screen.getByTestId('sign-in-google'));
    await flush();
    expect(screen.getByText('a@example.com')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sign-out'));
    await fireEvent.press(await screen.findByTestId('sign-out-confirm'));
    expect(screen.getByTestId('sign-in-email').props.value).toBe('');
  });

  it('says nothing when the sheet was closed', async () => {
    const { store } = setup(async () => false);
    await show(<SignInScreen store={store} />);
    await fireEvent.press(screen.getByTestId('sign-in-google'));
    await flush();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['google/failed', 'Google sign-in did not work. Check your connection and try again.'],
    [
      'google/no-play-services',
      'Google sign-in needs Google Play services, which are missing or out of date on this phone.',
    ],
    // Not "wrong password": none was given.
    [
      'auth/invalid-credential',
      'Google sign-in did not work. Check your connection and try again.',
    ],
    ['auth/network-request-failed', 'Network error. Check your connection and try again.'],
  ])('explains %s', async (code, message) => {
    const { store } = setup(() => Promise.reject(coded(code)));
    await show(<SignInScreen store={store} />);
    await fireEvent.press(screen.getByTestId('sign-in-google'));
    await flush();
    expect(screen.getByText(message)).toBeOnTheScreen();
  });

  it('signs up as well, then the account screen takes over', async () => {
    const t = setup(async () => {
      t.push(google);
      return true;
    });
    await show(<SignUpScreen store={t.store} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up with Google' }));
    await flush();
    expect(screen.getByText('to /sign-in')).toBeOnTheScreen();
  });
});

describe('brother or sister, for an account made with Google', () => {
  const open = async () => {
    const { store } = setup(async () => true, google);
    // Saving asks the app's own store whether it is still this account.
    jest.spyOn(authModule, 'authStore').mockReturnValue(store);
    await show(<SignInScreen store={store} />);
    await flush();
  };

  it('asks, saves only that, and does not ask again', async () => {
    applyServerProfile('u1', { uid: 'u1' });
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Sister' }));
    await flush();
    expect(mockRequest).toHaveBeenCalledWith('/user/me', {
      method: 'PATCH',
      body: { gender: 'female' },
      asUid: 'u1',
    });
    expect(genderOf('u1')).toBe('female');
    expect(screen.queryByTestId('gender-female')).toBeNull();
  });

  it('keeps asking when it could not be saved', async () => {
    applyServerProfile('u1', { uid: 'u1' });
    mockRequest.mockRejectedValue(new ApiError({ kind: 'network' }));
    await open();
    await fireEvent.press(screen.getByTestId('gender-male'));
    await flush();
    expect(screen.getByText('Something went wrong. Please try again.')).toBeOnTheScreen();
    expect(genderOf('u1')).toBeNull();
  });

  it.each([{ gender: 'male' }, { gender: 'prefer_not_say' }, undefined])(
    'does not ask when the server said %p',
    async (user) => {
      applyServerProfile('u1', user);
      await open();
      expect(screen.queryByTestId('gender-male')).toBeNull();
    }
  );
});
