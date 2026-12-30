import { ownActions } from '@/features/moments/ownActions';
import type { QuranSummary } from '@/features/quran/types';
import { readAyat } from '@/features/quran/readAyat';
import { GUEST_SUMMARY } from '@/features/quran/logic/khatam';
import { quranOpOf, readOp } from '@/features/quran/logic/writes';
import { ownedKey, queryClient, setCacheOwner } from '@/lib/query';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// The Quran goal's light comes from the person's own reading, after it is saved, and never from the server's numbers.

const DAY = '2026-12-25';
const mockState: { owner: string; ops: unknown[] } = { owner: 'u1', ops: [] };
const mockRead = jest.fn();
jest.mock('@/features/quran/writesStore', () => ({
  quranWrites: () => ({ get: () => mockState, readAyat: mockRead }),
}));

const server = (todayAyat: number) =>
  queryClient().setQueryData<QuranSummary>(ownedKey('u1', 'quran', 'summary', DAY), {
    ...GUEST_SUMMARY,
    todayAyat,
    goalMet: todayAyat >= 5,
    profile: { ...GUEST_SUMMARY.profile, dailyGoalAyat: 5 },
  });
const vars = (ayah: number) => ({ surah: 2, track: 'read' as const, ayat: [ayah] });
const light = () => ownActions.takeGoal('quran', 'u1', DAY);

beforeEach(() => {
  setCacheOwner('u1');
  prefStore.remove(PREF_KEYS.goalLight);
  mockState.ops = [];
  mockRead.mockReset().mockImplementation(async (v: ReturnType<typeof vars>) => {
    const op = readOp('u1', v, { today: DAY, timezoneOffset: -360 });
    mockState.ops.push(quranOpOf({ path: op.path, body: JSON.stringify(op.body) }));
  });
});
afterEach(() => {
  queryClient().clear();
  setCacheOwner(null);
});

it('the āyah that reaches the goal gives the light, the ones before and after it do not', async () => {
  server(3);
  await readAyat(vars(1), DAY);
  expect(light()).toBe(false);
  await readAyat(vars(2), DAY);
  expect(light()).toBe(true);
  await readAyat(vars(3), DAY);
  expect(light()).toBe(false);
});

it('a goal the server says is reached gives none', async () => {
  server(9);
  await readAyat(vars(1), DAY);
  expect(light()).toBe(false);
});

it('a reading that could not be saved leaves no note and no light', async () => {
  server(4);
  mockRead.mockRejectedValue(new Error('full'));
  const before = ownActions.rev('quran');
  await expect(readAyat(vars(1), DAY)).rejects.toThrow('full');
  expect(ownActions.rev('quran')).toBe(before);
  expect(light()).toBe(false);
});
