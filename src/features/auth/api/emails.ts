import { api } from '@/lib/api';
import type { Lang } from '@/lib/i18n';

import type { Gender } from '../profile';

// Account emails come from our server, with links to bustandeen.com (web `useAuthEmails.ts`). The answers to the
// first two are the same whether or not the email has an account.

export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  gender: Gender;
}

/** Emails a link. The account is made only when that link is opened and a password chosen. */
export const requestSignUpLink = (input: SignUpInput, lang: Lang): Promise<unknown> =>
  api.request('/auth/signup/start', { method: 'POST', body: { ...input, lang }, auth: 'none' });

export const requestPasswordReset = (email: string, lang: Lang): Promise<unknown> =>
  api.request('/auth/password-reset', { method: 'POST', body: { email, lang }, auth: 'none' });

/** For the signed-in account whose email is not confirmed yet. */
export const requestVerificationEmail = (uid: string, lang: Lang): Promise<unknown> =>
  api.request('/auth/send-verification', { method: 'POST', body: { lang }, asUid: uid });
