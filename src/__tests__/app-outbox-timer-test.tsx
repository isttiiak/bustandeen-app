import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { act, render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { api } from '@/lib/api';
import { appOutbox, resetAppOutboxForTests, useAppOutbox } from '@/sync/appOutbox';
import type { SqlRunner } from '@/sync/outbox/repo';

// P4-16: while the app is open, a write that failed offline is sent again when its backoff ends, without a
// new write or a return to the app. In the background no timer runs.

function openDb(): SqlRunner {
  const db = new DatabaseSync(':memory:');
  const dir = join(__dirname, '../db/migrations');
  for (const f of readdirSync(dir)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  return {
    run: (sql, params = []) => void db.prepare(sql).run(...params),
    all: <T,>(sql: string, params: readonly (string | number | null)[] = []) =>
      db.prepare(sql).all(...params) as T[],
    transaction: (fn) => fn(),
  };
}

let mockDb: SqlRunner;
jest.mock('@/db/runner', () => ({ openSqlRunner: () => Promise.resolve(mockDb) }));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
let mockId = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockId}` }));
jest.mock('@/features/auth/store', () => ({
  authStore: () => ({
    get: () => ({ status: 'signed_in', verified: true, user: { uid: 'u1' } }),
    subscribe: () => () => undefined,
  }),
}));

const request = api.request as jest.Mock;
let appListener: ((s: AppStateStatus) => void) | null = null;

function Root() {
  useAppOutbox();
  return null;
}

/** Lets the outbox's promise chain settle under fake timers. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers({ now: 1_000_000 });
  mockDb = openDb();
  mockId = 0;
  resetAppOutboxForTests();
  request.mockReset();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
    appListener = fn as (s: AppStateStatus) => void;
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const queueOne = async () => {
  const o = await appOutbox();
  o.enqueue({ ownerUid: 'u1', domain: 'salat', method: 'PATCH', path: '/salat/prayer', body: {} });
};

it('sends a write that failed offline when its 30 s backoff ends', async () => {
  request.mockRejectedValueOnce(new TypeError('Network request failed')).mockResolvedValue({});
  await queueOne();
  await render(<Root />);
  await act(settle);
  expect(request).toHaveBeenCalledTimes(1);

  await act(async () => {
    jest.advanceTimersByTime(29_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(1);

  await act(async () => {
    jest.advanceTimersByTime(1_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(2);
  expect((await appOutbox()).unsent('u1', 'salat')).toBe(0);
  // Nothing left waiting: no more sends, however long the app stays open.
  await act(async () => {
    jest.advanceTimersByTime(15 * 60_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(2);
});

it('keeps backing off while still offline (30 s, then 60 s)', async () => {
  request.mockRejectedValue(new TypeError('Network request failed'));
  await queueOne();
  await render(<Root />);
  await act(settle);
  await act(async () => {
    jest.advanceTimersByTime(30_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => {
    jest.advanceTimersByTime(59_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => {
    jest.advanceTimersByTime(1_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(3);
});

it('runs no timer in the background; the return to the app sends', async () => {
  request.mockRejectedValueOnce(new TypeError('Network request failed')).mockResolvedValue({});
  await queueOne();
  await render(<Root />);
  await act(settle);
  await act(async () => appListener?.('background'));
  await act(async () => {
    jest.advanceTimersByTime(60_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(1); // the 30 s timer was cleared on the way out
  await act(async () => {
    appListener?.('active');
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(2);
});

it("also after a feature's own flush (the salat store calls the engine directly), not only the app's", async () => {
  request.mockResolvedValueOnce({}); // nothing waits at start
  await render(<Root />);
  await act(settle);
  request.mockReset();
  request.mockRejectedValueOnce(new TypeError('Network request failed')).mockResolvedValue({});
  await act(async () => {
    await queueOne();
    await (await appOutbox()).flush(); // as `salatWrites().markPrayer` does
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(30_000);
    await settle();
  });
  expect(request).toHaveBeenCalledTimes(2);
  expect((await appOutbox()).unsent('u1', 'salat')).toBe(0);
});
