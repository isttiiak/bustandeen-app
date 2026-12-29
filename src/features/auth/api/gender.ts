import { api } from '@/lib/api';

import { applyServerProfile, type Gender } from '../profile';
import { authStore } from '../store';

/** Saves only the gender (web `useSetGender`), asked after sign-in (GenderCard). */
export async function saveGender(uid: string, gender: Gender): Promise<void> {
  await api.request('/user/me', { method: 'PATCH', body: { gender }, asUid: uid });
  // Signed out, or another account, while the server was answering: it is saved there, and not kept here.
  const { status, user } = authStore().get();
  if (status === 'signed_in' && user?.uid === uid) applyServerProfile(uid, { gender });
}
