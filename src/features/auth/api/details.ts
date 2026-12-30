import { api } from '@/lib/api';

import { isAvatarId, type AvatarId } from '../content/avatars';
import { keepProfile } from '../profile';
import { authStore } from '../store';

/** The longest texts the server takes (web `user.schemas.ts`). */
export const DETAIL_MAX = { bio: 250, occupation: 100, city: 100 } as const;

/** The rest of the profile, as on the website. Kept only in the encrypted cache of server answers, which a sign-out empties;
 *  the few fields other pages need are in `profile.ts`. */
export interface ProfileDetails {
  /** YYYY-MM-DD, or '' without one. */
  birthDate: string;
  bio: string;
  occupation: string;
  /** The website's English name of the country. */
  country: string;
  city: string;
  /** News about Bustandeen by email; null when the server does not say. */
  emailUpdates: boolean | null;
  totalZikr: number | null;
  /** A photo of their own, shown on the website only. */
  photo: boolean;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function detailsOf(user: unknown): ProfileDetails {
  const u = (user ?? {}) as Record<string, unknown>;
  const born = text(u.birthDate).slice(0, 10);
  return {
    birthDate: /^\d{4}-\d{2}-\d{2}$/.test(born) ? born : '',
    bio: text(u.bio),
    occupation: text(u.occupation),
    country: text(u.country),
    city: text(u.city),
    emailUpdates: typeof u.emailUpdates === 'boolean' ? u.emailUpdates : null,
    totalZikr:
      typeof u.totalCount === 'number' && Number.isFinite(u.totalCount)
        ? Math.max(0, Math.floor(u.totalCount))
        : null,
    photo: text(u.photoUrl) !== '',
  };
}

export async function fetchDetails(uid: string): Promise<ProfileDetails> {
  const res = await api.request<{ user?: unknown } | null>('/user/me', { asUid: uid });
  if (!res?.user) throw new Error('No profile in the answer');
  return detailsOf(res.user);
}

export type DetailsPatch = Partial<
  Pick<ProfileDetails, 'birthDate' | 'bio' | 'occupation' | 'country' | 'city'>
> & { emailUpdates?: boolean };

/** Saves these fields only; '' removes one. False when the person had signed out before the server answered: it is saved
 *  there, and nothing of it may be kept here. */
export async function saveDetails(uid: string, patch: DetailsPatch): Promise<boolean> {
  const body = { ...patch, ...(patch.birthDate === '' ? { birthDate: null } : null) };
  await api.request('/user/me', { method: 'PATCH', body, asUid: uid });
  if (!stillHere(uid)) return false;
  if (patch.country !== undefined) keepProfile(uid, { country: patch.country });
  return true;
}

/** Saves the picture; null: the first letter of the name. The server takes a photo away when one is chosen. */
export async function saveAvatar(uid: string, avatar: AvatarId | null): Promise<boolean> {
  await api.request('/user/me', { method: 'PATCH', body: { avatarId: avatar }, asUid: uid });
  if (!stillHere(uid)) return false;
  keepProfile(uid, { avatar: isAvatarId(avatar) ? avatar : undefined });
  return true;
}

function stillHere(uid: string): boolean {
  const { status, user } = authStore().get();
  return status === 'signed_in' && user?.uid === uid;
}
