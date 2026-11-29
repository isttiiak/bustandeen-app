import {
  getAuth,
  getIdToken,
  onAuthStateChanged,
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
  signOut: () => signOut(getAuth()),
  session: async (force) => {
    const user = getAuth().currentUser;
    return user ? { uid: user.uid, token: await getIdToken(user, force) } : null;
  },
};
