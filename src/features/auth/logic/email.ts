import { ApiError } from '@/lib/api/errors';

// Rules and messages for the sign-up, password reset and email confirmation screens (web `AuthSignUp.tsx`,
// `AuthSignIn.tsx`). The messages are i18n keys.

/** The same in every language, as on the website. */
export const EMAIL_EXAMPLE = 'you@example.com';

/** The website's rule: a real domain with an ending of two letters or more. */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

type Wording = Record<'tooMany' | 'network' | 'generic', string>;

const WORDING = {
  signUp: {
    tooMany: 'authSignUp.errTooManyRequests',
    network: 'authSignUp.errNetwork',
    generic: 'authSignUp.errGeneric',
  },
  reset: {
    tooMany: 'authSignIn.errTooManyRequestsReset',
    network: 'authSignIn.errNetwork',
    generic: 'authSignIn.errResetGeneric',
  },
  verify: {
    tooMany: 'authSignIn.errTooManyRequestsReset',
    network: 'authSignIn.errNetwork',
    generic: 'app.auth.verifySendFailed',
  },
} satisfies Record<string, Wording>;

/** Why an account email could not be asked for. The server never says whether an account exists, so only
 *  its limits and network trouble show up here. */
export function emailErrorKey(kind: keyof typeof WORDING, error: unknown): string {
  const words = WORDING[kind];
  if (error instanceof ApiError) {
    if (error.status === 429) return words.tooMany;
    if (error.kind === 'network' || error.kind === 'timeout') return words.network;
  }
  return words.generic;
}

/** Asked to confirm an email that is confirmed already (on the website, or another phone). */
export const alreadyVerified = (error: unknown): boolean =>
  error instanceof ApiError && error.serverError === 'already_verified';
