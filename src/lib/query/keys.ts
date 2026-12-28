import type { QueryKey } from '@tanstack/react-query';

// Every server query key starts with the account it belongs to (doc 04 section 6):
// `[uid, domain, ...parts]`, for example `[uid, 'salat', 'log', '2026-12-07']`. Two accounts never share
// an entry, and a sign-out can drop exactly one account's data.

/** Domains whose answers are never written to `query_cache`: Rayhanah, whose newest answer has an encrypted table of its
 *  own (`isHerDays`, D56), and Quran Foundation's texts, whose terms allow no copy on the phone. */
export const MEMORY_ONLY_DOMAINS: readonly string[] = ['cycle', 'tafsir', 'transliteration'];

/** The owner part of a guest's key: such a query is disabled and never saved. */
export const NO_OWNER = '';

export function ownedKey(owner: string, domain: string, ...parts: readonly unknown[]): QueryKey {
  return [owner, domain, ...parts];
}

/** The key belongs to this account: it starts with its uid and names a domain. */
export function isOwnedBy(key: QueryKey, owner: string | null): boolean {
  return owner !== null && key[0] === owner && typeof key[1] === 'string' && key[1] !== '';
}

/** Her days as read from the server (`['cycle', 'excuse', today]`): the one answer kept in `cycle_cache`. */
export const isHerDays = (key: QueryKey): boolean => key[1] === 'cycle' && key[2] === 'excuse';

/** Salat statistics that leave her excused days out, so the days could be worked out from a saved copy. */
const TELLS_HER_DAYS: readonly unknown[] = ['analytics', 'journey', 'bounceBack', 'debtHistory'];

/** May this answer be saved on the phone? `cycle`: the account may have Rayhanah days (`mayHaveCycle`). */
export function isPersistable(key: QueryKey, cycle: boolean): boolean {
  if (typeof key[1] !== 'string' || MEMORY_ONLY_DOMAINS.includes(key[1])) return false;
  return !(cycle && key[1] === 'salat' && TELLS_HER_DAYS.includes(key[2]));
}
