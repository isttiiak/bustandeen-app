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

/** The message for a failed Google sign-in. Google's own refusals (`google/...`, the module) say little more. */
export function googleErrorKey(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'google/no-play-services') return 'app.auth.googleNoPlay';
  // Said of a password on the other form; here it is Google's token that Firebase did not accept.
  if (code === 'auth/invalid-credential') return 'app.auth.googleFailed';
  if (typeof code === 'string' && code.startsWith('auth/')) return signInErrorKey(error);
  return 'app.auth.googleFailed';
}
