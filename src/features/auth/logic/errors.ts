/** The message for a failed sign-in (web `AuthSignIn.tsx` `mapFirebaseError`). Returns an i18n key. */
export function signInErrorKey(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'authSignIn.errInvalidCredential';
    case 'auth/invalid-email':
      return 'authSignIn.errInvalidEmail';
    case 'auth/user-disabled':
      return 'authSignIn.errUserDisabled';
    case 'auth/too-many-requests':
      return 'authSignIn.errTooManyRequests';
    case 'auth/network-request-failed':
      return 'authSignIn.errNetwork';
    default:
      return 'authSignIn.errGeneric';
  }
}
