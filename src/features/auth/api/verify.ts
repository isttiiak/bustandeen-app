import { syncHijriFromServer } from '@/features/hijri/store';
import { syncDayStartFromServer } from '@/features/settings/dayStart';
import { api } from '@/lib/api';

import { applyServerProfile } from '../profile';

/** Tells the server this account signed in; it creates the account's row the first time. The reply carries the
 *  person's Hijri offset and choice and when their day starts, copied to this phone as on the website (`App.tsx`
 *  after verify), and gender (Jumu'ah, Rayhanah). */
export async function verifyAccount(uid: string): Promise<unknown> {
  const res = await api.request<{ user?: unknown }>('/auth/verify', {
    method: 'POST',
    body: {},
    asUid: uid,
  });
  applyServerProfile(uid, res?.user);
  await syncHijriFromServer(uid, res?.user);
  await syncDayStartFromServer(uid, res?.user);
  return res;
}
