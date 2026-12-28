import { isMoment, type ClosedAccount } from '@/lib/api/errors';
import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import type { OutboxOp } from './outbox/repo';
import { MAX_OP_AGE_MS, MAX_OP_AGE_RETURNED_MS } from './outbox/rules';

// What this phone knows of accounts that were closed and wait 30 days to be deleted (website v5.246.0). It outlives a
// restart, so a closed account also stays closed without a connection, and a sign-out, so that what is left of the
// account here can go once it is deleted (`wipeDeletedAccounts`).

/** Closed, or brought back at `backAt` (ms). */
type Note = ClosedAccount | { backAt: number };

const isNote = (v: unknown): v is Note => {
  const n = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return typeof n.backAt === 'number' || (isMoment(n.deleteAfter) && 'canReopen' in n);
};

export function closedNotes(store: PrefStore = prefStore): Record<string, Note> {
  try {
    const saved: unknown = JSON.parse(store.getString(PREF_KEYS.closedAccounts) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    return Object.fromEntries(
      Object.entries(saved).filter((e): e is [string, Note] => isNote(e[1]))
    );
  } catch {
    return {};
  }
}

function change(uid: string, note: Note | null, store: PrefStore): void {
  const { [uid]: _, ...rest } = closedNotes(store);
  const next = note ? { ...rest, [uid]: note } : rest;
  if (Object.keys(next).length) store.setString(PREF_KEYS.closedAccounts, JSON.stringify(next));
  else store.remove(PREF_KEYS.closedAccounts);
}

/** The account as this phone last heard of it, or null when it is open. */
export function closedNote(uid: string, store: PrefStore = prefStore): ClosedAccount | null {
  const note = closedNotes(store)[uid];
  return note && 'deleteAfter' in note ? note : null;
}

export const noteClosed = (
  uid: string,
  { deleteAfter, canReopen }: ClosedAccount,
  store: PrefStore = prefStore
): void => change(uid, { deleteAfter, canReopen }, store);

/** The server accepts the account again. Does nothing for one that was never closed. */
export function noteBack(
  uid: string,
  now: number = Date.now(),
  store: PrefStore = prefStore
): void {
  if (closedNote(uid, store)) change(uid, { backAt: now }, store);
}

export function forgetClosedNote(uid: string, store: PrefStore = prefStore): void {
  if (uid in closedNotes(store)) change(uid, null, store);
}

/** A write made before its account came back may wait longer: it could not be sent while the account was closed. */
export function maxOpAge(
  op: Pick<OutboxOp, 'ownerUid' | 'createdAt'>,
  store: PrefStore = prefStore
): number {
  const note = closedNotes(store)[op.ownerUid];
  return note && 'backAt' in note && op.createdAt <= note.backAt
    ? MAX_OP_AGE_RETURNED_MS
    : MAX_OP_AGE_MS;
}
