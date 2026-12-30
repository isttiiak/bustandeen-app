import { api } from '@/lib/api';

/** Tells the server a new account has seen its introduction, so the website does not show its own (web `useOnboarding`).
 *  Best effort: without it the website only asks once more. */
export async function saveOnboarded(uid: string): Promise<void> {
  await api
    .request('/user/me', { method: 'PATCH', body: { onboarded: true }, asUid: uid })
    .catch(() => undefined);
}
