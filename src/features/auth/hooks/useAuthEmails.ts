import { useMutation } from '@tanstack/react-query';

import { useLang } from '@/features/settings/langStore';

import {
  requestPasswordReset,
  requestSignUpLink,
  requestVerificationEmail,
  type SignUpInput,
} from '../api/emails';

// Never queued: with no connection they fail at once and the screen says so. `gcTime: 0` drops the typed name and
// email as soon as the screen is gone.
const now = { networkMode: 'always', gcTime: 0 } as const;

export function useSignUpLink() {
  const lang = useLang();
  return useMutation({ ...now, mutationFn: (i: SignUpInput) => requestSignUpLink(i, lang) });
}

export function usePasswordResetEmail() {
  const lang = useLang();
  return useMutation({ ...now, mutationFn: (e: string) => requestPasswordReset(e, lang) });
}

export function useVerificationEmail() {
  const lang = useLang();
  return useMutation({ ...now, mutationFn: (uid: string) => requestVerificationEmail(uid, lang) });
}
