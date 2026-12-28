import type { Session } from '@/lib/api/client';

export interface AuthUser {
  uid: string;
  email: string | null;
  /** As Firebase keeps it on the phone, for a greeting. */
  name?: string | null;
  emailVerified: boolean;
  /** How this account can sign in. Left out: a password. */
  methods?: readonly SignInMethod[];
}

export type SignInMethod = 'password' | 'google';

/** Both show Google's sheet and answer false when the person closed it. */
export interface GoogleBackend {
  signIn: () => Promise<boolean>;
  /** Proves it is still the person: the same Google account once more. */
  reauthenticate: () => Promise<boolean>;
}

/** The part of Firebase the app uses; a fake in tests. */
export interface AuthBackend {
  onUser: (cb: (user: AuthUser | null) => void) => () => void;
  signIn: (email: string, password: string) => Promise<void>;
  /** Proves it is still the person: the signed-in account's password once more. */
  reauthenticate: (password: string) => Promise<void>;
  /** Asks Firebase for the account again, with a new token if its email is confirmed by now. */
  refresh: () => Promise<AuthUser | null>;
  /** Left out where Google sign-in cannot work (iOS, or a build without its configuration). */
  google?: GoogleBackend;
  signOut: () => Promise<void>;
  session: (force: boolean) => Promise<Session | null>;
}
