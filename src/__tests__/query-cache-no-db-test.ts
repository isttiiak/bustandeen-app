import type { AuthSnapshot } from '@/features/auth/store';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { createAppQueryClient, getCacheOwner, setCacheOwner } from '@/lib/query';
import { startQueryCache } from '@/sync/queryCache';

// The database cannot open: signing out still takes the account's own places off the phone (doc 05).

jest.mock('@/db/runner', () => ({ openSqlRunner: () => Promise.reject(new Error('locked')) }));

it('signing out forgets the account’s preferences without a database too', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  let snap: AuthSnapshot = {
    status: 'signed_in',
    user: { uid: 'a', email: null, emailVerified: true },
    verified: true,
    ended: null,
  };
  let tell = () => undefined as void;
  const auth = {
    get: () => snap,
    subscribe: (l: () => void) => {
      tell = l;
      return () => undefined;
    },
  };
  const client = createAppQueryClient();
  await startQueryCache(auth, client);
  expect(getCacheOwner()).toBe('a');
  prefStore.setString(PREF_KEYS.quranListenPos, '{"67":{}}');
  snap = { ...snap, status: 'guest', user: null };
  tell();
  expect(getCacheOwner()).toBeNull();
  expect(prefStore.getString(PREF_KEYS.quranListenPos)).toBeUndefined();
  client.clear();
  setCacheOwner(null);
});
