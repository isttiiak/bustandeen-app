import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import { useAuth } from './store';

// Profile fields the website reads from the sign-in reply (`/auth/verify`, `toClientUser`): only gender so far.
// Kept on the phone so it is known offline at the next start, for the account that sent it.

export type Gender = 'male' | 'female';

interface Saved {
  uid: string;
  gender: Gender | null;
  /** The account has no answer at all, so the person can be asked. Not set for "other" or "prefer not to say". */
  missing?: boolean;
}

const listeners = new Set<() => void>();
let cache: { raw: string | undefined; value: Saved | null } | null = null;

function read(store: PrefStore = prefStore): Saved | null {
  const raw = store.getString(PREF_KEYS.profile);
  if (cache && cache.raw === raw) return cache.value;
  let value: Saved | null = null;
  try {
    const v = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    if (v && typeof v.uid === 'string') {
      value = {
        uid: v.uid,
        gender: v.gender === 'male' || v.gender === 'female' ? v.gender : null,
        missing: v.missing === true,
      };
    }
  } catch {
    value = null;
  }
  cache = { raw, value };
  return value;
}

/** Copies the fields this app uses from the server's user (leniently; anything unknown is left out). */
export function applyServerProfile(uid: string, user: unknown, store: PrefStore = prefStore): void {
  const g = (user as { gender?: unknown } | null | undefined)?.gender;
  const next: Saved = { uid, gender: g === 'male' || g === 'female' ? g : null };
  if (user && !g) next.missing = true;
  store.setString(PREF_KEYS.profile, JSON.stringify(next));
  listeners.forEach((l) => l());
}

/** The gender of this account, if the server has told this phone; null when unknown or another account. */
export function genderOf(
  uid: string | null | undefined,
  store: PrefStore = prefStore
): Gender | null {
  const saved = read(store);
  return uid && saved?.uid === uid ? saved.gender : null;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Whether this account may have Rayhanah days: any not known to be a brother's. Days recorded before a gender was changed
 *  or cleared still count on the server, and a profile may not have reached this phone yet. */
export function mayHaveCycle(uid: string, store: PrefStore = prefStore): boolean {
  const saved = read(store);
  return saved?.uid !== uid || saved.gender !== 'male';
}

/** The signed-in account's gender, or null. */
export function useAccountGender(): Gender | null {
  const auth = useAuth();
  const uid = auth.status === 'signed_in' ? (auth.user?.uid ?? null) : null;
  return useSyncExternalStore(subscribe, () => genderOf(uid));
}

/** Whether the server has told this phone about the signed-in account at all: until then it is not known whose days to ask
 *  for. True for a guest. */
export function useProfileKnown(): boolean {
  const auth = useAuth();
  const uid = auth.status === 'signed_in' ? (auth.user?.uid ?? null) : null;
  return useSyncExternalStore(subscribe, () => uid === null || read()?.uid === uid);
}

function skippedBy(store: PrefStore): string[] {
  try {
    const v: unknown = JSON.parse(store.getString(PREF_KEYS.genderSkipped) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** This account leaves the question unanswered: it is not asked again on this phone. */
export function skipGender(uid: string, store: PrefStore = prefStore): void {
  const rest = skippedBy(store).filter((x) => x !== uid);
  store.setString(PREF_KEYS.genderSkipped, JSON.stringify([...rest, uid]));
  listeners.forEach((l) => l());
}

/** For an account that was deleted. */
export function forgetGenderSkip(uid: string, store: PrefStore = prefStore): void {
  const all = skippedBy(store);
  const rest = all.filter((x) => x !== uid);
  if (rest.length === all.length) return;
  if (rest.length) store.setString(PREF_KEYS.genderSkipped, JSON.stringify(rest));
  else store.remove(PREF_KEYS.genderSkipped);
}

/** The server knows this account and has no gender for it, and the person has not skipped the question. */
export function useAskGender(uid: string): boolean {
  return useSyncExternalStore(subscribe, () => {
    const saved = read();
    return saved?.uid === uid && saved.missing === true && !skippedBy(prefStore).includes(uid);
  });
}
