import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as plainRender, screen } from '@testing-library/react-native';

import { ayahIndex } from '@/features/quran/logic/ayahRanges';
import { GUEST_SUMMARY } from '@/features/quran/logic/khatam';
import { createReadingCount } from '@/features/quran/logic/readingCount';
import type { ReadVars } from '@/features/quran/logic/writes';
import { getLastRead, getResume, saveResume } from '@/features/quran/place';
import { KhatamReader } from '@/features/quran/screens/KhatamReader';
import { setReaderView } from '@/features/quran/store';
import type { QuranSummary } from '@/features/quran/types';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { ToastProvider } from '@/ui/Overlays';

// P6-08: reading on in the khatam (web `useReadingLog.ts`, `useReaderNavigation.ts`, mode=khatam).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useIsFocused: () => true,
}));
jest.mock('@/platform/recitation', () => ({ openSound: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'session-0001' }));
const mockSummary = jest.fn();
jest.mock('@/features/quran/api/notes', () => ({ fetchQuranNotes: async () => [] }));
jest.mock('@/features/quran/api/summary', () => ({ fetchQuranSummary: () => mockSummary() }));
let mockAccount: string | null = null;
const mockQueued: { path: string; body: Record<string, unknown> }[] = [];
jest.mock('@/sync/appOutbox', () => ({
  queueAccount: () => mockAccount,
  subscribeAppOutbox: () => () => undefined,
  beforeSending: () => undefined,
  syncAccount: () => mockAccount,
  appOutbox: async () => ({
    unsentOps: () => [],
    refusedOps: () => [],
    unsent: () => 0,
    enqueue: (op: (typeof mockQueued)[0]) => (mockQueued.push(op), 'op'),
    replaceKeyed: (op: (typeof mockQueued)[0]) => (mockQueued.push(op), 'op'),
    flush: async () => undefined,
  }),
}));

function visit(currentAyah: number, ahead: number[] = []) {
  const reads: ReadVars[] = [];
  const count = createReadingCount({
    khatam: true,
    owner: 'a',
    account: () => 'a',
    today: () => '2026-12-25',
    now: () => Date.now(),
    newId: () => 'session-0001',
    readAyat: (vars) => void reads.push(vars),
    saveSession: () => undefined,
    onGoal: () => undefined,
  });
  count.setNumbers({ ayat: 0, goal: 0, khatam: { currentAyah, ahead } });
  return { reads, count };
}

describe('counting in the khatam', () => {
  it('goes on the khatam’s track, and no surah is credited as read to the end', () => {
    const { reads, count } = visit(ayahIndex(112, 1));
    count.open({ surah: 112, ayah: 1 });
    for (const ayah of [1, 2, 3]) count.pass({ surah: 112, ayah });
    count.finish(112);
    count.scrolled([1, 2, 3, 4, 5].map((ayah) => ({ surah: 113, ayah })));
    expect(reads).toEqual([
      { surah: 112, track: 'khatam', ayat: [1, 2, 3, 4] },
      { surah: 113, track: 'khatam', ayat: [1, 2, 3, 4, 5] },
    ]);
  });

  it('nothing behind its place is new', () => {
    const { reads, count } = visit(ayahIndex(2, 30));
    count.scrolled([28, 29, 30, 31].map((ayah) => ({ surah: 2, ayah })));
    count.flushAll();
    expect(reads).toEqual([{ surah: 2, track: 'khatam', ayat: [30, 31] }]);
  });

  it('is complete with the last āyah it waited for, and not over a gap', () => {
    const last = [1, 2, 3, 4, 5, 6].map((ayah) => ({ surah: 114, ayah }));
    const whole = visit(ayahIndex(114, 1));
    whole.count.scrolled(last.slice(0, 5));
    expect(whole.count.isKhatamDone()).toBe(false);
    // The first five have reached the account meanwhile.
    whole.count.setNumbers({
      ayat: 5,
      goal: 0,
      khatam: { currentAyah: ayahIndex(114, 6), ahead: [] },
    });
    whole.count.scrolled(last.slice(5));
    expect(whole.count.isKhatamDone()).toBe(true);

    const gap = visit(ayahIndex(113, 2));
    gap.count.scrolled(last);
    expect(gap.count.isKhatamDone()).toBe(false);
    // Its missing āyāt, read later.
    const filled = visit(ayahIndex(113, 2), [ayahIndex(114, 1), ayahIndex(114, 6)]);
    filled.count.scrolled([2, 3, 4, 5].map((ayah) => ({ surah: 113, ayah })));
    expect(filled.count.isKhatamDone()).toBe(true);
  });
});

describe('the reader', () => {
  const journey = (currentAyah: number, started = true): QuranSummary => ({
    ...GUEST_SUMMARY,
    profile: {
      ...GUEST_SUMMARY.profile,
      currentAyah,
      khatamStartedAt: started ? '2026-12-01T00:00:00Z' : null,
    },
  });
  const back = jest.fn();
  const settle = () => act(async () => void (await new Promise((d) => setTimeout(d, 20))));
  const open = async (s: QuranSummary) => {
    mockSummary.mockResolvedValue(s);
    await plainRender(
      <QueryClientProvider client={queryClient()}>
        <ToastProvider>
          <KhatamReader onBack={back} />
        </ToastProvider>
      </QueryClientProvider>
    );
    await settle();
  };
  const press = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  const place = () => screen.getByTestId('reader-place').props.accessibilityLabel as string;

  beforeEach(async () => {
    back.mockClear();
    mockQueued.length = 0;
    mockAccount = 'a';
    setCacheOwner('a');
    queryClient().clear();
    prefStore.remove(PREF_KEYS.quranLast);
    prefStore.remove(PREF_KEYS.quranPos);
    setReaderView('one');
    await act(async () => setLang('en'));
  });
  afterEach(() => queryClient().clear());

  it('opens at the khatam’s place, with no jumping and no question about another one', async () => {
    saveResume({ surah: 2, ayah: 100 });
    await open(journey(ayahIndex(2, 30)));
    expect(place()).toBe('Khatam journey, Al-Baqara, 30 of 286, Juz 1');
    expect(screen.getByText('Khatam at 2:30')).toBeTruthy();
    expect(screen.queryByTestId('continue-reading')).toBeNull();
    expect(screen.getByTestId('reader-place').props.onClick).toBeUndefined();
  });

  it('goes on into the next surah, and keeps the place of other reading as it is', async () => {
    saveResume({ surah: 113, ayah: 3 });
    await open(journey(ayahIndex(112, 3)));
    await press('next-ayah');
    expect(screen.queryByTestId('prev-surah')).toBeNull();
    await press('next-ayah');
    expect(place()).toContain('1 of 5');
    expect(screen.queryByTestId('continue-reading')).toBeNull();
    await press('next-ayah');
    expect(getResume(113)).toBe(3);
    expect(getLastRead()).toEqual({ surah: 113, ayah: 2 });
    const reads = mockQueued.filter((q) => q.path === '/quran/read-ayat').map((q) => q.body);
    expect(reads).toEqual([expect.objectContaining({ surah: 112, track: 'khatam', ayat: [3, 4] })]);
    expect(reads[0]).not.toHaveProperty('completedSurah');
  });

  it('says that the khatam is complete only when it is', async () => {
    await open(journey(ayahIndex(114, 6)));
    await press('next-ayah');
    expect(screen.getByText('Khatm complete. Allahu akbar!')).toBeTruthy();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('list: no way to the surah before', async () => {
    setReaderView('list');
    await open(journey(ayahIndex(112, 1)));
    expect(screen.getByTestId('next-surah')).toBeTruthy();
    expect(screen.queryByTestId('prev-surah')).toBeNull();
  });

  it('a khatam that was never begun is not read in: its page is shown', async () => {
    await open(journey(0, false));
    expect(screen.getByText('Begin from Al-Fatihah')).toBeTruthy();
    expect(screen.queryByTestId('reader-place')).toBeNull();
  });
});
