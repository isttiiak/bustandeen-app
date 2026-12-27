import { syncHijriFromServer } from '@/features/hijri/store';
import { syncDayStartFromServer } from '@/features/settings/dayStart';
import { api } from '@/lib/api';

import { applyServerProfile } from '../profile';

/** Tells the server this account signed in; it creates the account's row the first time. The reply carries the
 *  person's Hijri offset and choice and when their day starts, copied to this phone as on the website (`App.tsx`
 *  after verify), and gender (Jumu'ah, Rayhanah).
 *
 *  `stillMe`: whether `uid` is still the account signed in. The answer can come after a sign-out, after the account was
 *  deleted or when somebody else has signed in, and then nothing of it may reach this phone. */
export async function verifyAccount(uid: string, stillMe: () => boolean): Promise<unknown> {
  const res = await api.request<{ user?: unknown }>('/auth/verify', {
    method: 'POST',
    body: {},
    asUid: uid,
  });
  if (!stillMe()) return res;
  applyServerProfile(uid, res?.user);
  // These two wait for the outbox first, so each looks again right before it writes.
  await syncHijriFromServer(uid, res?.user, stillMe);
  await syncDayStartFromServer(uid, res?.user, stillMe);
  return res;
}
