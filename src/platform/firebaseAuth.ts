import {
  EmailAuthProvider,
  getAuth,
  getIdToken,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from '@react-native-firebase/auth';

import type { AuthBackend } from '@/features/auth/logic/backend';

// The native Firebase SDK keeps the sign-in in its own storage and refreshes tokens. The app stores neither
// tokens nor passwords.
export const firebaseBackend: AuthBackend = {
  onUser: (cb) =>
    onAuthStateChanged(getAuth(), (u) =>
      cb(u ? { uid: u.uid, email: u.email, emailVerified: u.emailVerified } : null)
    ),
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
  signOut: () => signOut(getAuth()),
  session: async (force) => {
    const user = getAuth().currentUser;
    return user ? { uid: user.uid, token: await getIdToken(user, force) } : null;
  },
};
