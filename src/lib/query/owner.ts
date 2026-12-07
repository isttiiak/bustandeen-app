import { useSyncExternalStore } from 'react';

// Whose server data the cache holds: the signed-in account's uid, or null for a guest. Set only by
// `src/sync/queryCache.ts`, which follows the sign-in; read by every server query (`useOwnedQuery`).

let owner: string | null = null;
const listeners = new Set<() => void>();

export function getCacheOwner(): string | null {
  return owner;
}

export function setCacheOwner(next: string | null): void {
  if (next === owner) return;
  owner = next;
  listeners.forEach((l) => l());
}

export function subscribeCacheOwner(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCacheOwner(): string | null {
  return useSyncExternalStore(subscribeCacheOwner, getCacheOwner);
}
