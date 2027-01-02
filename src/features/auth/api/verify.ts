import { syncHijriFromServer } from '@/features/hijri/store';
import { syncDayStartFromServer } from '@/features/settings/dayStart';
import { api } from '@/lib/api';

import { applyServerProfile, savedProfile } from '../profile';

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
  await keep(uid, res?.user, stillMe);
  // The country, which Automatic follows, is only in the whole profile. Not waited for: offline the saved one stays.
  if (res?.user && stillMe()) {
    const before = savedProfile();
    let looked = false;
    readAccount(uid, () => {
      if (!stillMe()) return false;
      // What was saved here while the server was answering is newer than its answer.
      const mine = looked || savedProfile() === before;
      looked = true;
      return mine;
    }).catch(() => undefined);
  }
  return res;
}

/** The same fields again (`GET /user/me`), for what was changed on the website while the app stayed open. */
export async function readAccount(uid: string, stillMe: () => boolean): Promise<void> {
  const res = await api.request<{ user?: unknown } | null>('/user/me', { asUid: uid });
  if (res?.user) await keep(uid, res.user, stillMe);
}

async function keep(uid: string, user: unknown, stillMe: () => boolean): Promise<void> {
  if (!stillMe()) return;
  applyServerProfile(uid, user);
  // These two wait for the outbox first, so each looks again right before it writes.
  await syncHijriFromServer(uid, user, stillMe);
  await syncDayStartFromServer(uid, user, stillMe);
}
