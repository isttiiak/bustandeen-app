import { openSqlRunner } from '@/db/runner';
import { forgetGenderSkip } from '@/features/auth/profile';
import { forgetHijriChoice } from '@/features/hijri/store';
import { NOTES_PATH } from '@/features/quran/logic/writes';
import { forgetDayStart } from '@/features/settings/dayStart';
import { BATCH_PATH } from '@/features/zikr/data/sync';
import { forgetAccountPrefs, PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import { closedNotes, forgetClosedNote } from './closedAccounts';
import { createOutboxRepo, type SqlRunner } from './outbox/repo';
import { MAX_OP_AGE_RETURNED_MS } from './outbox/rules';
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

/** What names this account in the phone's preferences. Safe while somebody else is signed in. */
function forgetOwner(uid: string, store: PrefStore): void {
  if (store.getString(PREF_KEYS.zikrGuestKept)?.startsWith(`${uid}:`)) {
    store.remove(PREF_KEYS.zikrGuestKept);
  }
  // The settings stay on the phone, but no longer as this account's, and never as the next one's.
  if (store.getString(PREF_KEYS.prefsUid) === uid) {
    store.remove(PREF_KEYS.prefsTs);
    store.setString(PREF_KEYS.prefsUid, DELETED_ACCOUNT);
  }
  forgetGenderSkip(uid, store);
  forgetClosedNote(uid, store);
}

export function wipeAccountPrefs(uid: string, store: PrefStore = prefStore): void {
  forgetAccountPrefs(uid, store);
  // Which of today's prayers added zikr: only a signed-in person's ticks write it.
  store.remove(PREF_KEYS.salatDhikrCredited);
  forgetOwner(uid, store);
}

export async function wipeAccount(uid: string): Promise<void> {
  wipeAccountPrefs(uid);
  // Also what a sign-out leaves for this phone: how the person dates the Hijri month, and when their day starts.
  forgetHijriChoice();
  forgetDayStart();
  wipeAccountRows(await openSqlRunner(), uid);
}

/** The server's daily job deletes a closed account up to a day after its moment. */
const DELETED_BY_MS = 2 * 24 * 3_600_000;

/**
 * Closed accounts whose day has passed: what a sign-out left of them here (writes and zikr counts never sent) goes too.
 * If one was brought back somewhere else meanwhile, those writes are too old to send by now. `current` is left alone.
 */
export async function wipeDeletedAccounts(
  current: string | null,
  now: number = Date.now(),
  store: PrefStore = prefStore
): Promise<void> {
  const gone = Object.entries(closedNotes(store)).filter(
    ([uid, n]) =>
      uid !== current && 'deleteAfter' in n && now > Date.parse(n.deleteAfter) + DELETED_BY_MS
  );
  if (!gone.length) return;
  const db = await openSqlRunner();
  for (const [uid] of gone) {
    // The rows first: the note is what brings us back here if this fails.
    wipeAccountRows(db, uid);
    forgetOwner(uid, store);
  }
}

/**
 * What signed-out accounts left waiting here and can never be sent any more goes: an account may have been closed on the
 * website, and then this phone never hears of it. 28 days is the longest any write can wait. Quran notes (the person's own
 * words) and zikr counts stay for the next sign-in. `current` is left alone: the outbox tells that person what it gives up.
 */
export async function forgetExpiredWrites(
  current: string | null,
  now: number = Date.now()
): Promise<void> {
  createOutboxRepo(await openSqlRunner()).forgetExpiredOfOthers(
    current,
    now - MAX_OP_AGE_RETURNED_MS,
    [NOTES_PATH, BATCH_PATH]
  );
}
