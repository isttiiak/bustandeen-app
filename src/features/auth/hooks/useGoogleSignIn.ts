import { useState } from 'react';

import { googleErrorKey } from '../logic/errors';
import type { AuthStore } from '../store';

/** "Continue with Google" on the sign-in and sign-up screens. `start` is undefined where Google cannot be used. */
export function useGoogleSignIn(
  store: AuthStore,
  onError: (key: string | null) => void,
  onDone?: () => void
) {
  const [busy, setBusy] = useState(false);
  const { google } = store;

  const start = async () => {
    if (busy || !google) return;
    setBusy(true);
    onError(null);
    try {
      // Closed without choosing an account: nothing to say, as on the website.
      if (await google.signIn()) onDone?.();
    } catch (e) {
      onError(googleErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return { busy, start: google ? start : undefined };
}
