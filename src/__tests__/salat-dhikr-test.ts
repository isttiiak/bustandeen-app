import { createZikrRepo } from '@/features/zikr/data/repo';
import { TAHLIL_NAME } from '@/features/zikr/content';
import { createZikrStore } from '@/features/zikr/store';
import {
  DEFAULT_TASBIH_MODE,
  TASBIH_MODES,
  getAutoCountDhikr,
  getTasbihMode,
  planDhikrCredit,
  setAutoCountDhikr,
  setDhikrCredited,
  setTasbihMode,
  tasbihDeltas,
  tasbihModeMeta,
  wasDhikrCredited,
} from '@/features/salat/logic/dhikr';
import { planTick, ticksLost } from '@/features/salat/logic/tracker';
import { PREF_KEYS, type PrefStore } from '@/lib/prefs';

import { openMigrated, runner } from '../../jest/sqlite';

// P4-09: ported from the website's salatPrefs.toggles.test.ts (after-salah tasbih, the auto-count toggle,
// dhikr-credit bookkeeping, v5.203.1), plus the credit plan (web creditDhikr) and the zikr store's addCounts.

function memoryPrefs(): PrefStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getString: (k) => data.get(k),
    setString: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

describe('after-salah tasbih', () => {
  it.each(TASBIH_MODES.map((m) => [m.id, m] as const))('%s adds up to 100', (_id, mode) => {
    expect(mode.steps.reduce((n, s) => n + s.count, 0)).toBe(100);
    expect(mode.source).toMatch(/^Ṣaḥīḥ Muslim 59[67]a$/);
  });

  it('the two forms differ only in how the hundred is completed', () => {
    expect(tasbihDeltas('takbir34')).toEqual({
      SubhanAllah: 33,
      Alhamdulillah: 33,
      'Allahu Akbar': 34,
    });
    expect(tasbihDeltas('tahlil')).toEqual({
      SubhanAllah: 33,
      Alhamdulillah: 33,
      'Allahu Akbar': 33,
      [TAHLIL_NAME]: 1,
    });
  });

  it('a reversal subtracts exactly what was added', () => {
    const add = tasbihDeltas('tahlil', 1);
    const sub = tasbihDeltas('tahlil', -1);
    for (const k of Object.keys(add)) expect(add[k]! + sub[k]!).toBe(0);
  });

  it('defaults to 33·33·34 and round-trips', () => {
    const prefs = memoryPrefs();
    expect(getTasbihMode(prefs)).toBe(DEFAULT_TASBIH_MODE);
    setTasbihMode(prefs, 'tahlil');
    expect(getTasbihMode(prefs)).toBe('tahlil');
    expect(prefs.data.get('bustandeen_tasbih_breakdown')).toBe('tahlil');
  });

  it("ignores the Zikr counter's unrelated '1'/'0' toggle value", () => {
    const prefs = memoryPrefs();
    prefs.setString(PREF_KEYS.tasbihBreakdown, '1');
    expect(getTasbihMode(prefs)).toBe(DEFAULT_TASBIH_MODE);
  });

  it('tasbihModeMeta falls back to the first form for an unknown id', () => {
    expect(tasbihModeMeta('x' as 'tahlil').id).toBe(TASBIH_MODES[0]!.id);
  });
});

describe('auto-count dhikr', () => {
  it('default on, then round-trips under the web key', () => {
    const prefs = memoryPrefs();
    expect(getAutoCountDhikr(prefs)).toBe(true);
    setAutoCountDhikr(prefs, false);
    expect(getAutoCountDhikr(prefs)).toBe(false);
    expect(prefs.data.get('bustandeen_salat_auto_count')).toBe('0');
    setAutoCountDhikr(prefs, true);
    expect(getAutoCountDhikr(prefs)).toBe(true);
  });
});

describe('dhikr-credit bookkeeping', () => {
  it('remembers each prayer and tag separately, for today only', () => {
    const prefs = memoryPrefs();
    setDhikrCredited(prefs, '2026-03-12', 'fajr', 'tasbeeh', true);
    setDhikrCredited(prefs, '2026-03-12', 'fajr', 'ayatulKursi', true);
    expect(wasDhikrCredited(prefs, '2026-03-12', 'fajr', 'tasbeeh')).toBe(true);
    expect(wasDhikrCredited(prefs, '2026-03-12', 'dhuhr', 'tasbeeh')).toBe(false);
    expect(wasDhikrCredited(prefs, '2026-03-13', 'fajr', 'tasbeeh')).toBe(false);

    setDhikrCredited(prefs, '2026-03-12', 'fajr', 'tasbeeh', false);
    expect(wasDhikrCredited(prefs, '2026-03-12', 'fajr', 'tasbeeh')).toBe(false);
    expect(wasDhikrCredited(prefs, '2026-03-12', 'fajr', 'ayatulKursi')).toBe(true);
  });

  it("a new day starts clean and overwrites yesterday's record", () => {
    const prefs = memoryPrefs();
    setDhikrCredited(prefs, '2026-03-12', 'isha', 'tasbeeh', true);
    setDhikrCredited(prefs, '2026-03-13', 'fajr', 'tasbeeh', true);
    expect(wasDhikrCredited(prefs, '2026-03-12', 'isha', 'tasbeeh')).toBe(false);
    expect(wasDhikrCredited(prefs, '2026-03-13', 'fajr', 'tasbeeh')).toBe(true);
  });

  it('a credit is taken back only from the counter day it was added to', () => {
    const prefs = memoryPrefs();
    // Isha's tasbih at 23:50, un-ticked at 00:10 in midnight mode: same prayer date.
    setDhikrCredited(prefs, '2026-03-12', 'isha', 'tasbeeh', true, '2026-03-12');
    expect(wasDhikrCredited(prefs, '2026-03-12', 'isha', 'tasbeeh', '2026-03-12')).toBe(true);
    expect(wasDhikrCredited(prefs, '2026-03-12', 'isha', 'tasbeeh', '2026-03-13')).toBe(false);
  });

  it('a corrupt record reads as nothing credited', () => {
    const prefs = memoryPrefs();
    prefs.setString(PREF_KEYS.salatDhikrCredited, '{bad');
    expect(wasDhikrCredited(prefs, '2026-03-12', 'fajr', 'tasbeeh')).toBe(false);
  });
});

describe('the credit plan (web creditDhikr)', () => {
  const base = {
    type: 'tasbeeh' as const,
    on: true,
    was: false,
    date: '2026-12-10',
    today: '2026-12-10',
    autoCount: true,
    credited: false,
    mode: 'takbir34' as const,
  };

  it('a tick today adds the tasbih; un-ticking takes back what was added', () => {
    expect(planDhikrCredit(base)).toEqual({
      kind: 'credit',
      on: true,
      deltas: { SubhanAllah: 33, Alhamdulillah: 33, 'Allahu Akbar': 34 },
    });
    expect(planDhikrCredit({ ...base, on: false, was: true, credited: true })).toEqual({
      kind: 'credit',
      on: false,
      deltas: { SubhanAllah: -33, Alhamdulillah: -33, 'Allahu Akbar': -34 },
    });
    expect(planDhikrCredit({ ...base, type: 'ayatulKursi' })).toEqual({
      kind: 'credit',
      on: true,
      deltas: { 'Ayatul Kursi': 1 },
    });
  });

  it('no change, or nothing credited, does nothing', () => {
    expect(planDhikrCredit({ ...base, was: true })).toEqual({ kind: 'none' });
    expect(planDhikrCredit({ ...base, on: false, was: true, credited: false })).toEqual({
      kind: 'none',
    });
  });

  it('auto-count off: the tick is saved, no count added', () => {
    expect(planDhikrCredit({ ...base, autoCount: false })).toEqual({ kind: 'markedOnly' });
  });

  it('another day: saved, no counts, and un-ticking there takes nothing', () => {
    expect(planDhikrCredit({ ...base, date: '2026-12-09' })).toEqual({ kind: 'todayOnly' });
    expect(planDhikrCredit({ ...base, date: '2026-12-09', on: false, was: true })).toEqual({
      kind: 'none',
    });
  });
});

describe('zikr store: addCounts', () => {
  async function setup() {
    const sqlite = await openMigrated(':memory:');
    const now = new Date(2026, 11, 10, 14, 0).getTime();
    const store = createZikrStore({
      open: async () => runner(sqlite),
      now: () => now,
      prefs: memoryPrefs(),
    });
    await store.start();
    return { sqlite, store };
  }

  it('tick then untick leaves the counts unchanged, and is sent as untimed', async () => {
    const { sqlite, store } = await setup();
    store.increment(); // one tap of SubhanAllah first
    const day = await store.addCounts(tasbihDeltas('takbir34'));
    expect(day).toBe(store.get().day);
    expect(store.get().rows.SubhanAllah).toEqual({ count: 34, shown: 34 });
    expect(store.get().rows['Allahu Akbar']).toEqual({ count: 34, shown: 34 });
    expect(store.get().todayTotal).toBe(101);

    const unsent = createZikrRepo(runner(sqlite)).unsent();
    expect(unsent.find((r) => r.zikrType === 'Allahu Akbar')).toMatchObject({
      amount: 34,
      untimedAmount: 34,
    });

    await store.addCounts(tasbihDeltas('takbir34', -1));
    expect(store.get().rows.SubhanAllah).toEqual({ count: 1, shown: 1 });
    expect(store.get().todayTotal).toBe(1);
  });

  it('never goes below 0', async () => {
    const { store } = await setup();
    expect(await store.addCounts({ 'Ayatul Kursi': -1 })).toBeNull();
    expect(store.get().rows['Ayatul Kursi']).toBeUndefined();
  });
});

describe('the tick write (web handleSubTag) and clearing a prayer', () => {
  const log = (entry: Record<string, unknown>) =>
    ({ date: '2026-12-10', prayers: { fajr: entry } }) as unknown as Parameters<
      typeof planTick
    >[0]['log'];
  const ctx = (entry: Record<string, unknown>) => ({
    signedIn: true,
    date: '2026-12-10',
    log: log(entry),
  });

  it('a tick keeps the status and the other tick; on an unmarked prayer it marks it Done', () => {
    const plan = planTick(ctx({ status: 'kaza', ayatulKursi: true }), 'fajr', 'tasbeeh', true);
    expect(plan).toMatchObject({
      kind: 'write',
      vars: { status: 'kaza', tasbeeh: true, ayatulKursi: true, location: 'home' },
    });
    expect(planTick(ctx({ status: 'pending' }), 'fajr', 'ayatulKursi', true)).toMatchObject({
      vars: { status: 'completed', ayatulKursi: true, tasbeeh: false },
    });
    expect(planTick({ ...ctx({}), signedIn: false }, 'fajr', 'tasbeeh', true)).toEqual({
      kind: 'guest',
    });
  });

  it('clearing or missing a Done prayer takes back both ticks; Done to Kaza keeps them', () => {
    const done = { status: 'completed', tasbeeh: true, ayatulKursi: true } as const;
    expect(ticksLost(done, 'pending')).toEqual(['tasbeeh', 'ayatulKursi']);
    expect(ticksLost(done, 'missed')).toEqual(['tasbeeh', 'ayatulKursi']);
    expect(ticksLost(done, 'kaza')).toEqual([]);
    expect(ticksLost({ status: 'completed', tasbeeh: true }, 'pending')).toEqual(['tasbeeh']);
    expect(ticksLost({ status: 'pending' }, 'completed')).toEqual([]);
  });
});
