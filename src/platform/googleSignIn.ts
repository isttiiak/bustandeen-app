import {
  getAuth,
  getIdToken,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  signInWithCredential,
} from '@react-native-firebase/auth';

import type { GoogleBackend } from '@/features/auth/logic/backend';

import nativeGoogle from '../../modules/bustan-google';

// Google sign-in on Android (D44): the module shows Google's sheet, Firebase gets the ID token, nothing keeps it.

/** Undefined where it cannot work: iOS, or a build without Firebase's web client id. The button is then not shown. */
export function googleBackend(): GoogleBackend | undefined {
  const google = nativeGoogle;
  if (!google?.isConfigured()) return undefined;

  return {
    signIn: async () => {
      const token = await google.getIdToken();
      if (!token) return false;
      await signInWithCredential(getAuth(), GoogleAuthProvider.credential(token));
      return true;
    },
    reauthenticate: async () => {
      const user = getAuth().currentUser;
      if (!user) throw new Error('No signed-in account');
      const token = await google.getIdToken();
      if (!token) return false;
      await reauthenticateWithCredential(user, GoogleAuthProvider.credential(token));
      // The server reads the moment of this check from the token (`auth_time`), so the old one will not do.
      await getIdToken(user, true);
      return true;
    },
  };
}

/** After a sign-out: the next person on this phone is asked which Google account to use. */
export async function forgetGoogleChoice(): Promise<void> {
  await nativeGoogle?.clearState().catch(() => undefined);
}
