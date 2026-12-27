import {
  dehydrate,
  focusManager,
  hydrate,
  type DehydratedState,
  type QueryClient,
} from '@tanstack/react-query';
import { AppState } from 'react-native';

import { openSqlRunner } from '@/db/runner';
import { forgetAccountPrefs } from '@/lib/prefs';
import { mayHaveCycle } from '@/features/auth/profile';
import type { AuthSnapshot } from '@/features/auth/store';
import {
  KEEP_MS,
  NO_OWNER,
  getCacheOwner,
  isOwnedBy,
  isPersistable,
  queryClient,
  setCacheOwner,
} from '@/lib/query';

import type { SqlRunner } from './outbox/repo';

// Cache ownership (doc 03 sections 7-8, doc 04 section 6). Server answers are saved per account in the
// encrypted `query_cache` table, so the last known data shows at once after a restart, also offline.
// A sign-out, or another account signing in, empties the cache in memory and deletes that account's saved
// rows: nobody ever sees another account's data. Answers of memory-only domains (Rayhanah) are never saved, nor a
// sister's salat statistics, which would tell her excused days.

/** Saved rows of another shape are ignored; bump after a breaking change of a cached answer. */
export const CACHE_VERSION = 1;
const SAVE_DELAY_MS = 2_000;

type SavedQuery = DehydratedState['queries'][number];
interface SavedRow {
  v: number;
  query: SavedQuery;
}

export function createQueryPersister(
  db: SqlRunner,
  client: QueryClient,
  now: () => number,
  cycleOf: (owner: string) => boolean = mayHaveCycle
) {
  return {
    /** Puts the account's saved answers (younger than a day) into the cache; drops the older ones. */
    restore(owner: string): void {
      const rows = db.all<{ data: string; updated_at: number }>(
        'SELECT data, updated_at FROM query_cache WHERE owner_uid = ?',
        [owner]
      );
      const oldest = now() - KEEP_MS;
      const cycle = cycleOf(owner);
      const queries: SavedQuery[] = [];
      for (const row of rows) {
        if (row.updated_at < oldest) continue;
        try {
          const saved = JSON.parse(row.data) as SavedRow;
          if (!isPersistable(saved.query.queryKey, cycle)) {
            // Saved by an earlier version, or before the phone knew whose account it is.
            db.run('DELETE FROM query_cache WHERE owner_uid = ? AND key = ?', [
              owner,
              saved.query.queryHash,
            ]);
            continue;
          }
          if (saved.v === CACHE_VERSION && isOwnedBy(saved.query.queryKey, owner)) {
            queries.push(saved.query);
          }
        } catch {
          // A damaged row is skipped; the next save replaces it.
        }
      }
      db.run('DELETE FROM query_cache WHERE owner_uid = ? AND updated_at < ?', [owner, oldest]);
      if (queries.length > 0) hydrate(client, { mutations: [], queries });
    },

    /** Writes the account's successful answers, replacing what was saved for it. */
    save(owner: string): void {
      const cycle = cycleOf(owner);
      const { queries } = dehydrate(client, {
        shouldDehydrateQuery: (q) =>
          q.state.status === 'success' &&
          isOwnedBy(q.queryKey, owner) &&
          isPersistable(q.queryKey, cycle),
      });
      db.transaction(() => {
        db.run('DELETE FROM query_cache WHERE owner_uid = ?', [owner]);
        for (const query of queries) {
          const row: SavedRow = { v: CACHE_VERSION, query };
          db.run('INSERT INTO query_cache (owner_uid, key, data, updated_at) VALUES (?, ?, ?, ?)', [
            owner,
            query.queryHash,
            JSON.stringify(row),
            query.state.dataUpdatedAt,
          ]);
        }
      });
    },

    /** Deletes everything saved for the account. */
    forget(owner: string): void {
      db.run('DELETE FROM query_cache WHERE owner_uid = ?', [owner]);
    },
  };
}

export type QueryPersister = ReturnType<typeof createQueryPersister>;

/** The account whose data may be cached, or `undefined` while Firebase has not read its session yet. */
export function cacheOwnerOf(auth: AuthSnapshot): string | null | undefined {
  if (auth.status === 'loading') return undefined;
  return auth.status === 'signed_in' ? (auth.user?.uid ?? null) : null;
}

export interface CacheBindingDeps {
  client: QueryClient;
  persister: QueryPersister;
  auth: { get: () => AuthSnapshot; subscribe: (l: () => void) => () => void };
  /** Timers, replaceable in tests. */
  later?: (fn: () => void, ms: number) => () => void;
}

const defaultLater = (fn: () => void, ms: number) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

/** Follows the sign-in: restores, saves (throttled) and clears the cache for the right account. */
export function bindQueryCache({
  client,
  persister,
  auth,
  later = defaultLater,
}: CacheBindingDeps) {
  let cancelSave: (() => void) | null = null;

  const saveNow = () => {
    cancelSave?.();
    cancelSave = null;
    const owner = getCacheOwner();
    if (!owner) return;
    try {
      persister.save(owner);
    } catch (e) {
      console.error('Query cache not saved', e instanceof Error ? e.name : 'unknown');
    }
  };

  const follow = () => {
    const next = cacheOwnerOf(auth.get());
    if (next === undefined) return;
    const prev = getCacheOwner();
    if (next === prev) return;
    cancelSave?.();
    cancelSave = null;
    // Leaving an account: nothing of it stays, in memory or on the phone.
    client.clear();
    if (prev) {
      persister.forget(prev);
      forgetAccountPrefs(prev);
    }
    setCacheOwner(next);
    if (next) persister.restore(next);
  };

  const stopCache = client.getQueryCache().subscribe((event) => {
    const owner = getCacheOwner();
    const { queryKey } = event.query;
    // A guest's query (no account, never fetched) carries an empty owner: allowed, never saved.
    if (event.type === 'added' && queryKey[0] !== NO_OWNER && !isOwnedBy(queryKey, owner)) {
      // Only `useOwnedQuery` makes server queries (lint); anything else is a bug, and is not kept.
      console.error('Query without its account refused');
      queueMicrotask(() => client.removeQueries({ queryKey, exact: true }));
      return;
    }
    if (!owner || cancelSave) return;
    if (event.type === 'updated' && event.action.type !== 'success') return;
    cancelSave = later(saveNow, SAVE_DELAY_MS);
  });

  follow();
  const stopAuth = auth.subscribe(follow);
  return {
    /** Saves at once (the app goes to the background). */
    saveNow,
    stop() {
      cancelSave?.();
      stopCache();
      stopAuth();
    },
  };
}

let started: Promise<void> | null = null;

/** Once at start: binds the shared client to the sign-in and to the app's foreground. */
export function startQueryCache(
  auth: CacheBindingDeps['auth'],
  client: QueryClient = queryClient()
): Promise<void> {
  // A return to the app counts as focus: stale answers are fetched again.
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
  started ??= openSqlRunner()
    .then((db) => {
      const binding = bindQueryCache({
        client,
        persister: createQueryPersister(db, client, Date.now),
        auth,
      });
      AppState.addEventListener('change', (s) => {
        if (s !== 'active') binding.saveNow();
      });
    })
    .catch((e: unknown) => {
      // Without the database the cache still works in memory, owned the same way.
      console.error('Query cache not opened', e instanceof Error ? e.name : 'unknown');
      const follow = () => {
        const next = cacheOwnerOf(auth.get());
        const prev = getCacheOwner();
        if (next === undefined || next === prev) return;
        client.clear();
        if (prev) forgetAccountPrefs(prev);
        setCacheOwner(next);
      };
      follow();
      auth.subscribe(follow);
    });
  return started;
}
