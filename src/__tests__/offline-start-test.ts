import { hijriOfDay, readHijriChoice } from '@/features/hijri/logic/inputs';
import { chooseHijri, HIJRI_DOMAIN, syncHijriFromServer } from '@/features/hijri/store';
import { resetSalatWritesForTests, salatWrites } from '@/features/salat/store';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { appOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';

// The app started without a connection: Firebase knows who is signed in, but the server has not confirmed it yet.
// What the person marks then must be kept, and sent only once the server has confirmed the sign-in.

let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockIds).padStart(12, '0')}`,
}));
let mockRunner: unknown = null;
jest.mock('@/db/runner', () => ({
  openSqlRunner: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    mockRunner ??= helpers.runner(await helpers.openMigrated());
    return mockRunner;
  },
}));
const mockAuth: { status: string; verified: boolean; user: { uid: string } | null } = {
  status: 'signed_in',
  verified: false,
  user: { uid: 'u1' },
};
jest.mock('@/features/auth/store', () => ({
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

const DAY = '2026-12-21';
const sent = () => api.request.mock.calls.map(([path, o]) => [path, o.method, o.asUid]);
const flush = async () => (await appOutbox()).flush();
/** The app killed and opened again: only the phone's database stays. */
const kill = () => {
  resetSalatWritesForTests();
  resetAppOutboxForTests();
  queryClient().clear(); // its day-long timers would keep the test run open
};

beforeEach(() => {
  mockRunner = null;
  kill();
  Object.assign(mockAuth, { status: 'signed_in', verified: false, user: { uid: 'u1' } });
  setCacheOwner('u1');
  api.request.mockReset().mockResolvedValue({ ok: true });
});
afterAll(() => {
  kill();
  setCacheOwner(null);
  prefStore.remove(PREF_KEYS.hijriOffset);
  prefStore.remove(PREF_KEYS.hijriManual);
});

describe('started without a connection', () => {
  it('a prayer, nafl and Tahajjud are kept through an app kill, then sent once confirmed', async () => {
    const mark = () =>
      Promise.all([
        salatWrites().markPrayer({ prayer: 'fajr', status: 'completed', date: DAY }),
        salatWrites().setNafl({ completed: true, types: [], rakat: 2, date: DAY }),
        salatWrites().setTahajjud({ night: DAY, done: true, rakat: 2 }),
      ]);
    expect((await mark()).every(Boolean)).toBe(true);
    await flush();
    expect(sent()).toEqual([]);
    kill();
    await salatWrites().start();
    expect(salatWrites().get().ops).toHaveLength(3);

    mockAuth.verified = true;
    await flush();
    expect(sent()).toHaveLength(3);
    expect(sent().every(([, , uid]) => uid === 'u1')).toBe(true);
    // A mark whose day was never read here stays on screen until it is.
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(salatWrites().get().ops).toHaveLength(0);
  });

  it('nothing kept for one account is ever sent as another', async () => {
    await salatWrites().markPrayer({ prayer: 'fajr', status: 'completed', date: DAY });
    Object.assign(mockAuth, { verified: true, user: { uid: 'u2' } });
    await flush();
    expect(sent()).toEqual([]);
  });

  it.each(['guest', 'unverified', 'loading'])('%s: a mark is not kept', async (status) => {
    Object.assign(mockAuth, { status });
    expect(
      await salatWrites().markPrayer({ prayer: 'fajr', status: 'completed', date: DAY })
    ).toBeNull();
  });

  it("the Hijri choice is not undone by the server's older copy", async () => {
    chooseHijri(-1);
    const waiting = async () => (await appOutbox()).unsent('u1', HIJRI_DOMAIN);
    for (let i = 0; i < 50 && (await waiting()) === 0; i += 1)
      await new Promise((r) => setImmediate(r));
    expect(sent()).toEqual([]);
    // Back online, the sign-in is confirmed and answers with what the server still holds.
    mockAuth.verified = true;
    await syncHijriFromServer('u1', { hijriOffset: 0, hijriManual: false }, () => true);
    expect(readHijriChoice(prefStore)).toBe(-1);
    expect(hijriOfDay(DAY, prefStore).day).toBe(11);
    await flush();
    expect(sent()).toEqual([['/user/me', 'PATCH', 'u1']]);
  });
});
