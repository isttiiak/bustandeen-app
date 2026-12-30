import type { AvatarArtId } from './avatarArt';

// The preset profile pictures, the website's own (`components/icons/AvatarGlyphs.tsx`): the profile stores only the id.
// Keep them the same as there, and never remove one: people have chosen it.

export type AvatarId = AvatarArtId;

/** The groups of the picker, in its order. */
export const AVATAR_GROUPS = ['sky', 'masjid', 'land', 'things', 'pattern', 'garden'] as const;

export type AvatarGroup = (typeof AVATAR_GROUPS)[number];
export type AvatarTone = 'emerald' | 'gold' | 'info' | 'pink' | 'warm';

export interface AvatarPreset {
  id: AvatarArtId;
  group: AvatarGroup;
  tone: AvatarTone;
}

export const AVATARS: readonly AvatarPreset[] = [
  { id: 'leaf', group: 'garden', tone: 'emerald' },
  { id: 'palm', group: 'garden', tone: 'gold' },
  { id: 'crescent', group: 'sky', tone: 'info' },
  { id: 'star', group: 'pattern', tone: 'gold' },
  { id: 'lantern', group: 'masjid', tone: 'warm' },
  { id: 'arch', group: 'masjid', tone: 'emerald' },
  { id: 'dome', group: 'masjid', tone: 'info' },
  { id: 'olive', group: 'garden', tone: 'info' },
  { id: 'rose', group: 'garden', tone: 'pink' },
  { id: 'mountain', group: 'land', tone: 'info' },
  { id: 'wave', group: 'land', tone: 'emerald' },
  { id: 'book', group: 'masjid', tone: 'gold' },
  { id: 'sun', group: 'sky', tone: 'gold' },
  { id: 'sunrise', group: 'sky', tone: 'warm' },
  { id: 'stars', group: 'sky', tone: 'emerald' },
  { id: 'cloud', group: 'sky', tone: 'pink' },
  { id: 'planet', group: 'sky', tone: 'gold' },
  { id: 'minaret', group: 'masjid', tone: 'pink' },
  { id: 'rehal', group: 'masjid', tone: 'warm' },
  { id: 'tasbih', group: 'masjid', tone: 'emerald' },
  { id: 'mat', group: 'masjid', tone: 'info' },
  { id: 'dunes', group: 'land', tone: 'warm' },
  { id: 'boat', group: 'land', tone: 'gold' },
  { id: 'tent', group: 'land', tone: 'pink' },
  { id: 'bridge', group: 'land', tone: 'info' },
  { id: 'fountain', group: 'land', tone: 'emerald' },
  { id: 'compass', group: 'things', tone: 'gold' },
  { id: 'hourglass', group: 'things', tone: 'info' },
  { id: 'cup', group: 'things', tone: 'warm' },
  { id: 'key', group: 'things', tone: 'emerald' },
  { id: 'pen', group: 'things', tone: 'pink' },
  { id: 'ewer', group: 'things', tone: 'gold' },
  { id: 'rosette', group: 'pattern', tone: 'pink' },
  { id: 'weave', group: 'pattern', tone: 'emerald' },
  { id: 'tile', group: 'pattern', tone: 'warm' },
];

export const isAvatarId = (v: unknown): v is AvatarId => AVATARS.some((a) => a.id === v);
