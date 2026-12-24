import { queueSettingsNow } from '@/features/settings/prefsSync';
import { batchCounts } from '@/features/zikr/data/sync';
import { syncZikrNow, zikrOnPhone } from '@/features/zikr/sync';
import { appOutbox, subscribeAppOutbox } from '@/sync/appOutbox';

import type { SignOutSyncDeps, Unsynced } from './logic/signOutSync';
import { authStore } from './store';

// The sign-out dialog on the app's own outbox and zikr counts.

async function summarise(uid: string): Promise<Unsynced> {
  await queueSettingsNow();
  const outbox = await appOutbox();
  const { unstaged, refused } = await zikrOnPhone(uid);
  let zikrCounts = unstaged;
  let changes = 0;
  for (const op of outbox.allUnsent(uid)) {
    const counts = batchCounts(op);
    if (counts === null) changes += 1;
    else zikrCounts += counts;
  }
  return { zikrCounts, changes, total: zikrCounts + changes, refusedZikr: refused };
}

async function send(uid: string): Promise<void> {
  const outbox = await appOutbox();
  // Only a sign-in the server has confirmed sends (`syncAccount`); after an offline start it is asked again first.
  await authStore().retryVerify();
  outbox.retryNow(uid);
  await syncZikrNow();
  await outbox.flush();
}

export const appSignOutSync: SignOutSyncDeps = {
  summarise,
  send,
  onRefused: (uid, listener) =>
    subscribeAppOutbox((e) => {
      if (e.type === 'given_up' && e.op.ownerUid === uid) listener();
    }),
};
