import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { AppState, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import type { AuthUser } from '@/features/auth/logic/backend';
import { emailDraft } from '@/features/auth/logic/draft';
import { emailErrorKey, isValidEmail } from '@/features/auth/logic/email';
import { ForgotPasswordScreen } from '@/features/auth/screens/ForgotPasswordScreen';
import { SignInScreen } from '@/features/auth/screens/SignInScreen';
import { SignUpScreen } from '@/features/auth/screens/SignUpScreen';
import { createAuthStore, useAuthStart, type AuthStore } from '@/features/auth/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError, httpError } from '@/lib/api/errors';

// Email sign-up, password reset and email confirmation (P2-11b), as on the website.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/zikr/components/ZikrAccountCard', () => ({ ZikrAccountCard: () => null }));
const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text>,
  };
});
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  setSessionProvider: jest.fn(),
  api: { request: (...args: unknown[]) => mockRequest(...args) },
}));

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const unconfirmed: AuthUser = { uid: 'u1', email: 'a@example.com', emailVerified: false };

function setup(user: AuthUser | null = null, verify = async (): Promise<unknown> => ({})) {
  let push: (u: AuthUser | null) => void = () => undefined;
  const refresh = jest.fn(async (): Promise<AuthUser | null> => user);
  const spy = jest.fn(verify);
  const store = createAuthStore({
    backend: {
      onUser: (cb) => {
        push = cb;
        cb(user);
        return () => undefined;
      },
      signIn: async () => undefined,
      signOut: jest.fn(async () => push(null)),
      reauthenticate: async () => undefined,
      refresh,
      session: async () => null,
    },
    verify: spy,
  });
  return { store, refresh, verify: spy, push: (u: AuthUser | null) => push(u) };
}

const show = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => {
  setLang('en');
  emailDraft.set('');
  jest.clearAllMocks();
  mockRequest.mockResolvedValue({ ok: true });
});

describe('rules', () => {
  it.each([
    ['name@domain.com', true],
    ['  name@domain.com ', true],
    ['name@domain', false],
    ['name@domain.c', false],
    ['na me@domain.com', false],
    ['', false],
  ])('%p is a usable email: %p', (email, ok) => expect(isValidEmail(email)).toBe(ok));

  it.each([
    [httpError(429, {}, null), 'authSignUp.errTooManyRequests'],
    [new ApiError({ kind: 'network' }), 'authSignUp.errNetwork'],
    [new ApiError({ kind: 'timeout' }), 'authSignUp.errNetwork'],
    [httpError(500, {}, null), 'authSignUp.errGeneric'],
    [new Error('x'), 'authSignUp.errGeneric'],
  ])('%s has its own message', (error, key) => expect(emailErrorKey('signUp', error)).toBe(key));
});

describe('sign-up', () => {
  async function fill(email = ' New@Example.com ') {
    const t = setup();
    t.store.start();
    await show(<SignUpScreen store={t.store} />);
    await fireEvent.changeText(screen.getByTestId('sign-up-first'), ' Amina ');
    await fireEvent.changeText(screen.getByTestId('sign-up-email'), email);
    await fireEvent.press(screen.getByTestId('sign-up-submit'));
    await flush();
  }

  it('emails a link, creates nothing, and says where it went', async () => {
    await fill();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledWith('/auth/signup/start', {
      method: 'POST',
      auth: 'none',
      body: {
        firstName: 'Amina',
        lastName: '',
        email: 'New@Example.com',
        lang: 'en',
      },
    });
    expect(screen.getByText('Check your inbox')).toBeOnTheScreen();
    expect(screen.getByText('New@Example.com')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sign-up-to-sign-in'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/sign-in');
    expect(emailDraft.get()).toBe('New@Example.com');
  });

  it('asks for the email in Bangla when the app is in Bangla', async () => {
    const t = setup();
    t.store.start();
    setLang('bn');
    await show(<SignUpScreen store={t.store} />);
    await fireEvent.changeText(screen.getByTestId('sign-up-email'), 'a@example.com');
    await fireEvent.press(screen.getByTestId('sign-up-submit'));
    await flush();
    expect(mockRequest.mock.calls[0]?.[1]).toMatchObject({ body: { lang: 'bn' } });
  });

  it('sends nothing for an email that cannot be right', async () => {
    await fill('name@domain');
    expect(mockRequest).not.toHaveBeenCalled();
    expect(
      screen.getByText('Please enter a valid email address (e.g. name@domain.com).')
    ).toBeOnTheScreen();
  });

  it.each(['en', 'bn'] as const)('does not ask brother or sister (%s)', async (lang) => {
    const t = setup();
    t.store.start();
    setLang(lang);
    await show(<SignUpScreen store={t.store} />);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByText(/Rayhanah|রায়হানাহ|Gender|লিঙ্গ/)).toBeNull();
  });

  it('says so with no connection and keeps the form', async () => {
    mockRequest.mockRejectedValue(new ApiError({ kind: 'network' }));
    await fill();
    expect(
      screen.getByText('Network error. Check your connection and try again.')
    ).toBeOnTheScreen();
    expect(screen.getByTestId('sign-up-first').props.value).toBe(' Amina ');
  });

  it('sends the same request again, and goes back for a wrong email', async () => {
    await fill();
    await fireEvent.press(screen.getByTestId('sign-up-resend'));
    await flush();
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1]).toEqual(mockRequest.mock.calls[0]);
    expect(screen.getByText('A new link is on its way.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sign-up-wrong-email'));
    expect(screen.getByTestId('sign-up-email')).toBeOnTheScreen();
  });

  it('is not for someone already in an account', async () => {
    const t = setup(unconfirmed);
    t.store.start();
    await show(<SignUpScreen store={t.store} />);
    expect(screen.getByText('to /sign-in')).toBeOnTheScreen();
  });
});

describe('forgot password', () => {
  it('starts from the email typed at sign-in and never says whether it has an account', async () => {
    emailDraft.set('a@example.com');
    await show(<ForgotPasswordScreen />);
    await fireEvent.press(screen.getByTestId('reset-submit'));
    await flush();
    expect(mockRequest).toHaveBeenCalledWith('/auth/password-reset', {
      method: 'POST',
      auth: 'none',
      body: { email: 'a@example.com', lang: 'en' },
    });
    expect(screen.getByText(/^If an account uses this email/)).toBeOnTheScreen();
  });

  it('names a rate limit', async () => {
    mockRequest.mockRejectedValue(httpError(429, {}, null));
    emailDraft.set('a@example.com');
    await show(<ForgotPasswordScreen />);
    await fireEvent.press(screen.getByTestId('reset-submit'));
    await flush();
    expect(
      screen.getByText('Too many requests. Please wait before trying again.')
    ).toBeOnTheScreen();
  });
});

describe('an email not confirmed yet', () => {
  async function open(verify?: () => Promise<unknown>) {
    const t = setup(unconfirmed, verify);
    t.store.start();
    await show(<SignInScreen store={t.store} />);
    return t;
  }

  it('sends the email again for this account', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('verify-resend'));
    await flush();
    expect(mockRequest).toHaveBeenCalledWith('/auth/send-verification', {
      method: 'POST',
      body: { lang: 'en' },
      asUid: 'u1',
    });
    expect(screen.getByText('Email resent! Check your inbox.')).toBeOnTheScreen();
  });

  it('opens the account once the email is confirmed, and says so until then', async () => {
    const t = await open();
    await fireEvent.press(screen.getByTestId('verify-check'));
    await flush();
    expect(screen.getByText(/^Your email is not verified yet/)).toBeOnTheScreen();
    expect(t.verify).not.toHaveBeenCalled();
    t.refresh.mockResolvedValue({ ...unconfirmed, emailVerified: true });
    await fireEvent.press(screen.getByTestId('verify-check'));
    await waitFor(() => expect(t.store.get()).toMatchObject({ status: 'signed_in' }));
    expect(t.verify).toHaveBeenCalledWith('u1', expect.any(Function));
  });

  it('looks again instead of sending when the server says it is confirmed already', async () => {
    const t = await open();
    mockRequest.mockRejectedValue(httpError(409, { error: 'already_verified' }, null));
    t.refresh.mockResolvedValue({ ...unconfirmed, emailVerified: true });
    await fireEvent.press(screen.getByTestId('verify-resend'));
    await waitFor(() => expect(t.store.get().status).toBe('signed_in'));
  });
});

describe('sign-in', () => {
  it('leaves nothing of the account in the form after a sign-out', async () => {
    const t = setup();
    t.store.start();
    await show(<SignInScreen store={t.store} />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), 'a@example.com');
    await fireEvent.changeText(screen.getByTestId('sign-in-password'), 'secret-1');
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    await flush();
    await act(async () => t.push({ ...unconfirmed, emailVerified: true }));
    await fireEvent.press(screen.getByTestId('sign-out'));
    await fireEvent.press(await screen.findByTestId('sign-out-confirm'));
    await flush();
    expect(screen.getByTestId('sign-in-email').props.value).toBe('');
    expect(screen.getByTestId('sign-in-password').props.value).toBe('');
    expect(emailDraft.get()).toBe('');
  });

  it('carries the typed email to the reset screen', async () => {
    const t = setup();
    t.store.start();
    await show(<SignInScreen store={t.store} />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), 'a@example.com');
    await fireEvent.press(screen.getByTestId('sign-in-forgot'));
    expect(mockRouter.push).toHaveBeenCalledWith('/forgot-password');
    expect(emailDraft.get()).toBe('a@example.com');
  });
});

describe('looking at the email again', () => {
  const Mount = ({ store }: { store: AuthStore }) => {
    useAuthStart(store);
    return null;
  };

  it('happens when the app comes back from the browser', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const t = setup(unconfirmed);
    await render(<Mount store={t.store} />);
    t.refresh.mockResolvedValue({ ...unconfirmed, emailVerified: true });
    await act(async () => listen.mock.calls.forEach(([, onChange]) => onChange('active')));
    await flush();
    expect(t.store.get()).toMatchObject({ status: 'signed_in', verified: true });
    listen.mockRestore();
  });

  it('ignores the answer after a sign-out', async () => {
    const t = setup(unconfirmed);
    t.store.start();
    let answer: (u: AuthUser) => void = () => undefined;
    t.refresh.mockReturnValue(new Promise((r) => (answer = r)));
    const looked = t.store.recheckEmail();
    t.push(null);
    answer({ ...unconfirmed, emailVerified: true });
    expect(await looked).toBe(false);
    expect(t.store.get().status).toBe('guest');
  });

  it('does not sign out someone whose token is older than the confirmation', async () => {
    const t = setup({ ...unconfirmed, emailVerified: true }, async () => {
      throw httpError(403, { error: 'email_not_verified' }, null);
    });
    t.store.start();
    await flush();
    expect(t.store.get()).toMatchObject({ status: 'unverified', ended: null });
  });
});

describe('the legal line', () => {
  it('opens the website pages over the app, not in an installed copy of the website', async () => {
    const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const open = jest
      .spyOn(WebBrowser, 'openBrowserAsync')
      .mockResolvedValueOnce({ type: 'opened' } as never)
      .mockRejectedValueOnce(new Error('no browser'));
    const t = setup();
    t.store.start();
    await show(<SignInScreen store={t.store} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Terms of Service' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Privacy Policy' }));
    expect(open.mock.calls).toEqual([
      ['https://bustandeen.com/terms'],
      ['https://bustandeen.com/privacy'],
    ]);
    // No browser that can do it: the plain link.
    await waitFor(() => expect(link.mock.calls).toEqual([['https://bustandeen.com/privacy']]));
    open.mockRestore();
    link.mockRestore();
  });
});
