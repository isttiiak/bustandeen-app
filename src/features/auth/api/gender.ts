import { api } from '@/lib/api';

import { applyServerProfile, type Gender } from '../profile';

/** Saves only the gender (web `useSetGender`), for an account made without it, such as with Google. */
export async function saveGender(uid: string, gender: Gender): Promise<void> {
  await api.request('/user/me', { method: 'PATCH', body: { gender }, asUid: uid });
  applyServerProfile(uid, { gender });
}
