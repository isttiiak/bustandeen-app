import { openSqlRunner } from '@/db/runner';
import { forgetHijriChoice } from '@/features/hijri/store';
import { forgetDayStart } from '@/features/settings/dayStart';
import { forgetAccountPrefs, PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import type { SqlRunner } from './outbox/repo';
import { DELETED_ACCOUNT } from './prefsSync';

// After an account is deleted nothing of it stays on this phone (doc 04 section 12), also what a sign-out keeps:
// writes not sent yet and its zikr counts. A guest's rows, other accounts' rows and this phone's settings stay.

/** Every table with an `owner_uid`, so a table a later feature adds is covered without a change here. */
export function wipeAccountRows(db: SqlRunner, uid: string): void {
  const tables = db.all<{ name: string }>(
    `SELECT m.name AS name FROM sqlite_master m JOIN pragma_table_info(m.name) c
     WHERE m.type = 'table' AND c.name = 'owner_uid'`
  );
  db.transaction(() => {
    for (const { name } of tables) db.run(`DELETE FROM "${name}" WHERE owner_uid = ?`, [uid]);
  });
}

export function wipeAccountPrefs(uid: string, store: PrefStore = prefStore): void {
  forgetAccountPrefs(uid, store);
  if (store.getString(PREF_KEYS.zikrGuestKept)?.startsWith(`${uid}:`)) {
    store.remove(PREF_KEYS.zikrGuestKept);
  }
  // Which of today's prayers added zikr: only a signed-in person's ticks write it.
  store.remove(PREF_KEYS.salatDhikrCredited);
  // The settings stay on the phone, but no longer as this account's, and never as the next one's.
  if (store.getString(PREF_KEYS.prefsUid) === uid) {
    store.remove(PREF_KEYS.prefsTs);
    store.setString(PREF_KEYS.prefsUid, DELETED_ACCOUNT);
  }
}

export async function wipeAccount(uid: string): Promise<void> {
  wipeAccountPrefs(uid);
  // Also what a sign-out leaves for this phone: how the person dates the Hijri month, and when their day starts.
  forgetHijriChoice();
  forgetDayStart();
  wipeAccountRows(await openSqlRunner(), uid);
}
