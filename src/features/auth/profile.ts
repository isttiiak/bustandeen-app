import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import { isAvatarId, type AvatarId } from './content/avatars';
import { useAuth } from './store';

// Profile fields the website reads from the sign-in reply (`/auth/verify`, `toClientUser`): gender and the profile's
// name. Kept on the phone so it is known offline at the next start, for the account that sent it.

export type Gender = 'male' | 'female';

interface Saved {
  uid: string;
  gender: Gender | null;
  /** The name of their profile, which they can change on the website; the sign-in's own (Google) may be another. */
  name?: string;
  /** Their ready-made picture (web `avatarId`). */
  avatar?: AvatarId;
  /** The profile's country, by its English name: Automatic follows its moon announcements, as on the website. */
  country?: string;
  /** When the account was made (ISO). */
  since?: string;
  /** A new account that has not had its introduction yet, here or on the website (web `utils/onboarding`). */
  fresh?: boolean;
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
        ...(typeof v.name === 'string' && v.name ? { name: v.name } : null),
        ...(isAvatarId(v.avatar) ? { avatar: v.avatar } : null),
        ...(typeof v.country === 'string' && v.country ? { country: v.country } : null),
        ...(typeof v.since === 'string' ? { since: v.since } : null),
        ...(v.fresh === true ? { fresh: true } : null),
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
  // An answer about the gender only says nothing of the name.
  const sent = (user as { displayName?: unknown } | null | undefined)?.displayName;
  const made = (user as { createdAt?: unknown } | null | undefined)?.createdAt;
  const saved = read(store);
  const before = saved?.uid === uid ? saved : null;
  const name = typeof sent === 'string' ? sent.trim() : before?.name;
  if (name) next.name = name;
  const since = typeof made === 'string' && !Number.isNaN(Date.parse(made)) ? made : before?.since;
  if (since) next.since = since;
  // The whole profile leaves out what is not set; an answer about one field only says nothing of these.
  const whole = user as { uid?: unknown; avatarId?: unknown; country?: unknown } | null | undefined;
  const isWhole = typeof whole?.uid === 'string';
  const avatar = isWhole ? whole.avatarId : before?.avatar;
  if (isAvatarId(avatar)) next.avatar = avatar;
  // The answer to a sign-in has the picture but not the country, and not the day the account was made (`/auth/verify`); only the
  // whole profile (`/user/me`) says by leaving it out that there is none.
  const country = isWhole && (whole.country || made) ? whole.country : before?.country;
  if (typeof country === 'string' && country.trim()) next.country = country.trim();
  const intro = user as { onboardingRequired?: unknown; onboardedAt?: unknown } | null | undefined;
  // An answer without the flag says nothing of it.
  const fresh =
    typeof intro?.onboardingRequired === 'boolean'
      ? intro.onboardingRequired && !intro.onboardedAt
      : before?.fresh;
  if (fresh) next.fresh = true;
  store.setString(PREF_KEYS.profile, JSON.stringify(next));
  listeners.forEach((l) => l());
}

/** What the person has just saved. The rest of the profile stays as it is. */
export function keepProfile(
  uid: string,
  patch: Partial<Pick<Saved, 'name' | 'avatar' | 'country'>>,
  store: PrefStore = prefStore
): void {
  const saved = read(store);
  if (saved?.uid !== uid) return;
  store.setString(PREF_KEYS.profile, JSON.stringify({ ...saved, ...patch }));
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

/** The name to greet the signed-in person with: the profile's, as on the website, else the sign-in's. */
export function useAccountName(): string | null {
  const { status, user } = useAuth();
  const uid = status === 'signed_in' ? (user?.uid ?? null) : null;
  const mine = useSyncExternalStore(subscribe, () => {
    const saved = read();
    return uid && saved?.uid === uid ? (saved.name ?? null) : null;
  });
  return uid ? mine || user?.name?.trim() || null : null;
}

/** One field of the signed-in account's saved profile. */
function useAccountField<K extends 'avatar' | 'country'>(key: K): Saved[K] {
  const { status, user } = useAuth();
  const uid = status === 'signed_in' ? (user?.uid ?? null) : null;
  return useSyncExternalStore(subscribe, () => {
    const saved = read();
    return uid && saved?.uid === uid ? saved[key] : undefined;
  });
}
/** The signed-in account's ready-made picture. */
export const useAccountPicture = () => useAccountField('avatar');
/** The signed-in account's country (English name). */
export const useAccountCountry = () => useAccountField('country');

/** The saved profile as it is now: another object once anything in it changed. */
export const savedProfile = (): Readonly<Saved> | null => read();

/** What the server has told this phone about this account, or null. */
export function useSavedProfile(uid: string): Readonly<Saved> | null {
  return useSyncExternalStore(subscribe, () => {
    const saved = read();
    return saved?.uid === uid ? saved : null;
  });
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
