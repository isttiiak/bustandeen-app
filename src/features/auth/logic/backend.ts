import type { Session } from '@/lib/api/client';

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

/** The part of Firebase the app uses; a fake in tests. */
export interface AuthBackend {
  onUser: (cb: (user: AuthUser | null) => void) => () => void;
  signIn: (email: string, password: string) => Promise<void>;
  /** Proves it is still the person: the signed-in account's password once more. */
  reauthenticate: (password: string) => Promise<void>;
  /** Asks Firebase for the account again, with a new token if its email is confirmed by now. */
  refresh: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
  session: (force: boolean) => Promise<Session | null>;
}
