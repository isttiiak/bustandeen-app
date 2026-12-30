import { api } from '@/lib/api';

import { keepProfile } from '../profile';
import { authStore } from '../store';

/** The longest name the server takes. */
export const NAME_MAX = 100;

/** Saves only the name of the profile, which the website shows too. */
export async function saveName(uid: string, name: string): Promise<void> {
  await api.request('/user/me', { method: 'PATCH', body: { displayName: name }, asUid: uid });
  // Signed out, or another account, while the server was answering: it is saved there, and not kept here.
  const { status, user } = authStore().get();
  if (status === 'signed_in' && user?.uid === uid) keepProfile(uid, { name });
}
