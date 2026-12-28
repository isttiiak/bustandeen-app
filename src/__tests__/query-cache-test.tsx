import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ReactNode } from 'react';

import { applyServerProfile } from '@/features/auth/profile';
import type { AuthSnapshot } from '@/features/auth/store';
import {
  KEEP_MS,
  createAppQueryClient,
  getCacheOwner,
  setCacheOwner,
  useOwnedQuery,
} from '@/lib/query';
import type { SqlRunner } from '@/sync/outbox/repo';
import { bindQueryCache, createQueryPersister } from '@/sync/queryCache';

// P4-01: server data is cached per account, survives a restart, and never shows to another account.

function openDb(): SqlRunner {
  const db = new DatabaseSync(':memory:');
  for (const m of ['0000_init', '0003_cycle_cache'])
    db.exec(readFileSync(join(__dirname, `../db/migrations/${m}.sql`), 'utf8'));
  return {
    run: (sql, params = []) => void db.prepare(sql).run(...params),
    all: <T,>(sql: string, params: readonly (string | number | null)[] = []) =>
      db.prepare(sql).all(...params) as T[],
    transaction: (fn) => fn(),
  };
}

function fakeAuth(status: AuthSnapshot['status'], uid?: string) {
  const listeners = new Set<() => void>();
  let snap: AuthSnapshot = {
    status,
    user: uid ? { uid, email: null, emailVerified: true } : null,
    verified: false,
    ended: null,
  };
  return {
    get: () => snap,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    set(next: AuthSnapshot['status'], nextUid?: string) {
      snap = {
        ...snap,
        status: next,
        user: nextUid ? { uid: nextUid, email: null, emailVerified: true } : null,
      };
      listeners.forEach((l) => l());
    },
  };
}

const clients: ReturnType<typeof createAppQueryClient>[] = [];
function newClient() {
  const c = createAppQueryClient();
  clients.push(c);
  return c;
}
afterEach(() => clients.splice(0).forEach((c) => c.clear()));

let clock = Date.UTC(2026, 11, 7, 12);
const now = () => clock;

function start(db: SqlRunner, auth: ReturnType<typeof fakeAuth>) {
  const client = newClient();
  const saves: (() => void)[] = [];
  const binding = bindQueryCache({
    client,
    persister: createQueryPersister(db, client, now),
    auth,
    later: (fn) => {
      saves.push(fn);
      return () => {
        const i = saves.indexOf(fn);
        if (i >= 0) saves.splice(i, 1);
      };
    },
  });
  return { client, binding, saves };
}

const rows = (db: SqlRunner) =>
  db.all<{ owner_uid: string; key: string }>('SELECT owner_uid, key FROM query_cache');

beforeEach(() => {
  setCacheOwner(null);
  clock = Date.UTC(2026, 11, 7, 12);
});

describe('query cache per account', () => {
  it('a sign-out, then another account, shows none of the first account', () => {
    const db = openDb();
    const auth = fakeAuth('signed_in', 'A');
    const { client, binding } = start(db, auth);
    expect(getCacheOwner()).toBe('A');
    client.setQueryData(['A', 'salat', 'log', '2026-12-07'], { fajr: 'completed' });
    binding.saveNow();
    expect(rows(db)).toHaveLength(1);

    auth.set('guest');
    expect(getCacheOwner()).toBeNull();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(rows(db)).toHaveLength(0);

    auth.set('signed_in', 'B');
    expect(getCacheOwner()).toBe('B');
    expect(client.getQueryData(['A', 'salat', 'log', '2026-12-07'])).toBeUndefined();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    binding.stop();
  });

  it.each([
    ['female', false],
    [null, false],
    ['male', true],
  ] as const)('salat statistics are saved on the phone, gender %s: %s', (gender, saved) => {
    applyServerProfile('A', { gender: gender ?? 'prefer_not_to_say' });
    const db = openDb();
    const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
    client.setQueryData(['A', 'salat', 'analytics', 30], { periodDays: 30, totalDays: 24 });
    client.setQueryData(['A', 'salat', 'journey', '2026-12-07'], []);
    client.setQueryData(['A', 'salat', 'bounceBack', '2026-12-07'], {});
    client.setQueryData(['A', 'salat', 'debtHistory', 7, '2026-12-07'], []);
    client.setQueryData(['A', 'salat', 'log', '2026-12-07'], { fajr: 'completed' });
    binding.saveNow();
    expect(rows(db)).toHaveLength(saved ? 5 : 1);
    expect(rows(db).some((r) => r.key.includes('analytics'))).toBe(saved);
    binding.stop();
  });

  it("a sister's statistics saved by an earlier version are deleted at the start, not shown", () => {
    applyServerProfile('A', { gender: 'male' });
    const db = openDb();
    const first = start(db, fakeAuth('signed_in', 'A'));
    first.client.setQueryData(['A', 'salat', 'analytics', 30], { totalDays: 24 });
    first.client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 2 });
    first.binding.saveNow();
    first.binding.stop();
    applyServerProfile('A', { gender: 'female' });
    setCacheOwner(null);
    const again = start(db, fakeAuth('signed_in', 'A'));
    expect(again.client.getQueryData(['A', 'salat', 'analytics', 30])).toBeUndefined();
    expect(again.client.getQueryData(['A', 'salat', 'debt'])).toEqual({ totalOwed: 2 });
    expect(rows(db)).toHaveLength(1);
    again.binding.stop();
  });

  it('before the phone knows whose account it is, statistics are not saved', () => {
    applyServerProfile('someone-else', { gender: 'male' });
    const db = openDb();
    const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
    client.setQueryData(['A', 'salat', 'analytics', 30], { totalDays: 24 });
    binding.saveNow();
    expect(rows(db)).toHaveLength(0);
    binding.stop();
  });

  it('switching straight from one account to another drops the first', () => {
    const db = openDb();
    const auth = fakeAuth('signed_in', 'A');
    const { client, binding } = start(db, auth);
    client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 3 });
    binding.saveNow();
    auth.set('signed_in', 'B');
    expect(client.getQueryData(['A', 'salat', 'debt'])).toBeUndefined();
    expect(rows(db).filter((r) => r.owner_uid === 'A')).toHaveLength(0);
    binding.stop();
  });

  it('survives a restart for the same account only', () => {
    const db = openDb();
    const first = start(db, fakeAuth('signed_in', 'A'));
    first.client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 2 });
    first.binding.saveNow();
    first.binding.stop();

    setCacheOwner(null);
    const again = start(db, fakeAuth('signed_in', 'A'));
    expect(again.client.getQueryData(['A', 'salat', 'debt'])).toEqual({ totalOwed: 2 });
    again.binding.stop();
  });

  it('waits for Firebase before choosing an account, then restores it', () => {
    const db = openDb();
    const seed = start(db, fakeAuth('signed_in', 'A'));
    seed.client.setQueryData(['A', 'zikr', 'summary'], { n: 1 });
    seed.binding.saveNow();
    seed.binding.stop();

    setCacheOwner(null);
    const auth = fakeAuth('loading');
    const { client, binding } = start(db, auth);
    expect(getCacheOwner()).toBeNull();
    expect(rows(db)).toHaveLength(1); // loading is not a sign-out
    auth.set('signed_in', 'A');
    expect(client.getQueryData(['A', 'zikr', 'summary'])).toEqual({ n: 1 });
    binding.stop();
  });

  it('drops saved answers older than a day', () => {
    const db = openDb();
    const first = start(db, fakeAuth('signed_in', 'A'));
    first.client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 2 }, { updatedAt: clock });
    first.binding.saveNow();
    first.binding.stop();

    clock += KEEP_MS + 1;
    setCacheOwner(null);
    const again = start(db, fakeAuth('signed_in', 'A'));
    expect(again.client.getQueryData(['A', 'salat', 'debt'])).toBeUndefined();
    expect(rows(db)).toHaveLength(0);
    again.binding.stop();
  });

  it('never writes Rayhanah (cycle) answers to the ordinary cache', () => {
    const db = openDb();
    const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
    client.setQueryData(['A', 'cycle', 'summary'], { active: null });
    client.setQueryData(['A', 'cycle', 'excuse', '2026-12-07'], { day: '2026-12-07' });
    client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 0 });
    binding.saveNow();
    expect(rows(db).map((r) => r.key)).toEqual([JSON.stringify(['A', 'salat', 'debt'])]);
    binding.stop();
  });

  describe('her days, in a table of their own (D56)', () => {
    const herRows = (db: SqlRunner) =>
      db.all<{ owner_uid: string; data: string }>('SELECT owner_uid, data FROM cycle_cache');
    const key = (day: string, uid = 'A') => [uid, 'cycle', 'excuse', day];

    beforeEach(() => applyServerProfile('A', { gender: 'female' }));

    it('only the newest answer is kept, and it is back after a restart weeks later', () => {
      const db = openDb();
      const first = start(db, fakeAuth('signed_in', 'A'));
      first.client.setQueryData(key('2026-12-06'), { day: '2026-12-06' }, { updatedAt: clock - 9 });
      first.client.setQueryData(key('2026-12-07'), { day: '2026-12-07' }, { updatedAt: clock });
      first.binding.saveNow();
      first.binding.stop();
      expect(herRows(db)).toHaveLength(1);

      clock += 20 * KEEP_MS;
      setCacheOwner(null);
      const again = start(db, fakeAuth('signed_in', 'A'));
      expect(again.client.getQueryData(key('2026-12-07'))).toEqual({ day: '2026-12-07' });
      expect(again.client.getQueryData(key('2026-12-06'))).toBeUndefined();
      again.binding.stop();
    });

    it('a save with nothing of hers in memory keeps the saved answer', () => {
      const db = openDb();
      const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
      client.setQueryData(key('2026-12-07'), { day: '2026-12-07' });
      binding.saveNow();
      client.removeQueries({ queryKey: key('2026-12-07') });
      binding.saveNow();
      expect(herRows(db)).toHaveLength(1);
      binding.stop();
    });

    it.each([['guest'], ['another account']])('a sign-out deletes it (then %s)', (then) => {
      const db = openDb();
      const auth = fakeAuth('signed_in', 'A');
      const { client, binding } = start(db, auth);
      client.setQueryData(key('2026-12-07'), { day: '2026-12-07' });
      binding.saveNow();
      if (then === 'guest') auth.set('guest');
      else auth.set('signed_in', 'B');
      expect(herRows(db)).toHaveLength(0);
      expect(client.getQueryCache().getAll()).toHaveLength(0);
      binding.stop();
    });

    it("a brother's account keeps none, also one saved before the phone knew", () => {
      const db = openDb();
      const first = start(db, fakeAuth('signed_in', 'A'));
      first.client.setQueryData(key('2026-12-07'), { day: '2026-12-07' });
      first.binding.saveNow();
      first.binding.stop();
      applyServerProfile('A', { gender: 'male' });
      setCacheOwner(null);
      const again = start(db, fakeAuth('signed_in', 'A'));
      expect(again.client.getQueryData(key('2026-12-07'))).toBeUndefined();
      expect(herRows(db)).toHaveLength(0);
      again.binding.stop();
    });

    it('a failed refresh does not put an older answer in place of the newest one', async () => {
      const db = openDb();
      const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
      client.setQueryData(key('2026-12-06'), { day: '2026-12-06' }, { updatedAt: clock - 9 });
      client.setQueryData(key('2026-12-07'), { day: '2026-12-07' }, { updatedAt: clock });
      await client
        .fetchQuery({
          queryKey: key('2026-12-07'),
          queryFn: () => Promise.reject(new Error('offline')),
          retry: false,
          staleTime: 0,
        })
        .catch(() => undefined);
      expect(client.getQueryState(key('2026-12-07'))?.status).toBe('error');
      binding.saveNow();
      const { query } = JSON.parse(herRows(db)[0]!.data) as { query: { state: object } };
      expect(query.state).toMatchObject({ data: { day: '2026-12-07' }, status: 'success' });
      // Nor when only the older one is left in memory.
      client.removeQueries({ queryKey: key('2026-12-07') });
      binding.saveNow();
      expect(herRows(db)[0]!.data).toContain('2026-12-07');
      binding.stop();
    });

    it.each([[null], ['B']])(
      'left by a sign-out this run did not see: deleted at the next start (as %s)',
      (next) => {
        const db = openDb();
        const first = start(db, fakeAuth('signed_in', 'A'));
        first.client.setQueryData(key('2026-12-07'), { day: '2026-12-07' });
        first.client.setQueryData(['A', 'salat', 'x'], 1);
        first.binding.saveNow();
        first.binding.stop();
        setCacheOwner(null);
        const again = start(db, next ? fakeAuth('signed_in', next) : fakeAuth('guest'));
        expect(herRows(db)).toHaveLength(0);
        expect(rows(db)).toHaveLength(0);
        again.binding.stop();
      }
    );

    it('a damaged row is deleted, not shown', () => {
      const db = openDb();
      db.run("INSERT INTO cycle_cache VALUES ('A', 'days', 'not json', 1)");
      const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
      expect(client.getQueryCache().getAll()).toHaveLength(0);
      expect(herRows(db)).toHaveLength(0);
      binding.stop();
    });
  });

  it('never writes Quran Foundation texts to the phone, whoever is signed in', () => {
    const db = openDb();
    const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
    // As the reader asks for them: for nobody. And if they were ever asked for an account.
    for (const owner of ['', 'A']) {
      client.setQueryData([owner, 'tafsir', 'text', 2, 255, 169], { text: 'Paragraph one' });
      client.setQueryData([owner, 'transliteration', 2], ['line one']);
    }
    client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 0 });
    binding.saveNow();
    expect(rows(db).map((r) => r.key)).toEqual([JSON.stringify(['A', 'salat', 'debt'])]);
    binding.stop();
  });

  it('saves a little after an answer arrives, not on every change', () => {
    const db = openDb();
    const { client, binding, saves } = start(db, fakeAuth('signed_in', 'A'));
    client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 1 });
    client.setQueryData(['A', 'salat', 'debt'], { totalOwed: 2 });
    expect(saves).toHaveLength(1);
    saves[0]!();
    expect(rows(db)).toHaveLength(1);
    binding.stop();
  });

  it('refuses a query whose key does not start with the account', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const db = openDb();
    const { client, binding } = start(db, fakeAuth('signed_in', 'A'));
    client.setQueryData(['salat', 'debt'], { totalOwed: 9 });
    await Promise.resolve();
    expect(client.getQueryData(['salat', 'debt'])).toBeUndefined();
    expect(error).toHaveBeenCalledWith('Query without its account refused');
    error.mockRestore();
    binding.stop();
  });
});

describe('useOwnedQuery', () => {
  const wrap = (client: ReturnType<typeof createAppQueryClient>) =>
    function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    };

  it('a guest makes no request and sees the placeholder', async () => {
    const client = newClient();
    const fetch = jest.fn(async () => 1);
    const { result } = await renderHook(
      () => useOwnedQuery({ domain: 'salat', key: ['debt'], fetch, placeholderData: 0 }),
      { wrapper: wrap(client) }
    );
    expect(result.current.data).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fetches for the account, under a key that starts with its uid', async () => {
    setCacheOwner('A');
    const client = newClient();
    const fetch = jest.fn(async (uid: string) => `${uid}-debt`);
    const { result } = await renderHook(
      () => useOwnedQuery({ domain: 'salat', key: ['debt'], fetch }),
      { wrapper: wrap(client) }
    );
    await waitFor(() => expect(result.current.data).toBe('A-debt'));
    expect(fetch).toHaveBeenCalledWith('A');
    expect(client.getQueryData(['A', 'salat', 'debt'])).toBe('A-debt');
  });
});
