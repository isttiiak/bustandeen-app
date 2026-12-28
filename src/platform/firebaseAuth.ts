import {
  connectAuthEmulator,
  EmailAuthProvider,
  getAuth,
  getIdToken,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from '@react-native-firebase/auth';

import type { AuthBackend, AuthUser, SignInMethod } from '@/features/auth/logic/backend';

import { forgetGoogleChoice, googleBackend } from './googleSignIn';

// Accounts on the developer's own computer (`e2e/local-auth.mjs`). Never in a release build.
if (__DEV__ && process.env.EXPO_PUBLIC_AUTH_EMULATOR) {
  connectAuthEmulator(getAuth(), process.env.EXPO_PUBLIC_AUTH_EMULATOR);
}

const METHODS: Record<string, SignInMethod> = { password: 'password', 'google.com': 'google' };

const toUser = (u: User): AuthUser => ({
  uid: u.uid,
  email: u.email,
  name: u.displayName,
  emailVerified: u.emailVerified,
  methods: u.providerData.flatMap((p) => METHODS[p.providerId] ?? []),
});

// The native Firebase SDK keeps the sign-in in its own storage and refreshes tokens. The app stores neither
// tokens nor passwords.
export const firebaseBackend: AuthBackend = {
  onUser: (cb) => onAuthStateChanged(getAuth(), (u) => cb(u ? toUser(u) : null)),
  signIn: async (email, password) => {
    await signInWithEmailAndPassword(getAuth(), email, password);
  },
  reauthenticate: async (password) => {
    const user = getAuth().currentUser;
    if (!user?.email) throw new Error('No signed-in email account');
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    // The server reads the moment of this check from the token (`auth_time`), so the old one will not do.
    await getIdToken(user, true);
  },
  refresh: async () => {
    const before = getAuth().currentUser;
    if (!before) return null;
    await reload(before);
    const user = getAuth().currentUser;
    // The server reads "confirmed" from the token, and the old one still says no.
    if (user?.emailVerified) await getIdToken(user, true);
    return user ? toUser(user) : null;
  },
  google: googleBackend(),
  signOut: async () => {
    try {
      await signOut(getAuth());
    } finally {
      await forgetGoogleChoice();
    }
  },
  session: async (force) => {
    const user = getAuth().currentUser;
    return user ? { uid: user.uid, token: await getIdToken(user, force) } : null;
  },
};
