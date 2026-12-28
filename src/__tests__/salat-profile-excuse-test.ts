import { applyServerProfile, genderOf } from '@/features/auth/profile';
import { readExcuse } from '@/features/rayhanah/api/excused';
import type { PrefStore } from '@/lib/prefs';

// P4-06: what the Salat tab reads beyond the salat log: the account's gender from sign-in (Jumu'ah, Rayhanah)
// and which prayers her Rayhanah days excuse, keeping nothing else of her record (CLAUDE.md rule 7).

function memory(): PrefStore {
  const m = new Map<string, string>();
  return {
    getString: (k) => m.get(k),
    setString: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
  } as PrefStore;
}

describe('the account gender', () => {
  it('is kept for the account that signed in, and unknown for any other', () => {
    const store = memory();
    applyServerProfile('u1', { gender: 'female', email: 'x' }, store);
    expect(genderOf('u1', store)).toBe('female');
    expect(genderOf('u2', store)).toBeNull();
    expect(genderOf(null, store)).toBeNull();
  });

  it('anything but male or female reads as unknown', () => {
    const store = memory();
    applyServerProfile('u1', { gender: 'other' }, store);
    expect(genderOf('u1', store)).toBeNull();
    applyServerProfile('u1', undefined, store);
    expect(genderOf('u1', store)).toBeNull();
  });
});

describe('the Rayhanah excuse', () => {
  it('keeps only the episode start and the partly excused days', () => {
    const summary = {
      ok: true,
      active: { type: 'hayd', startDate: '2026-12-08', dayCount: 3, maxDays: 10, beyondMax: false },
      prediction: { nextStart: '2027-01-05', avgCycleDays: 28, avgPeriodDays: 6, basedOnCycles: 4 },
      logs: [{ _id: 'x', type: 'hayd', startDate: '2026-12-08', endDate: null }],
      partialDays: [{ date: '2026-12-08', excused: ['asr', 'maghrib', 'isha', 'tarawih'] }],
      days: [{ date: '2026-12-08', flow: 'heavy' }],
    };
    expect(readExcuse(summary)).toEqual({
      activeStart: '2026-12-08',
      partialDays: [{ date: '2026-12-08', excused: ['asr', 'maghrib', 'isha'] }],
      // P7-04: her episodes as day spans, for fasts; type and id dropped.
      intervals: [{ start: '2026-12-08', end: null }],
      active: true,
      excusedDays: null,
      lastExcusedDay: null,
      asksLastDay: false,
      fastEpisodes: null,
    });
  });

  it('every excused day, finished episodes too; the notes and marks beside them are dropped', () => {
    const five = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const read = readExcuse({
      excusedDays: [{ date: '2026-12-01', excused: five, note: 'x' }, { date: 'soon' }, null],
    });
    expect(read.excusedDays).toEqual([{ date: '2026-12-01', excused: five }]);
  });

  it('no episode, or an unexpected answer: nothing is excused', () => {
    const none = {
      activeStart: null,
      partialDays: [],
      intervals: [],
      active: false,
      excusedDays: null,
      lastExcusedDay: null,
      asksLastDay: false,
      fastEpisodes: null,
    };
    expect(readExcuse({ active: null })).toEqual(none);
    expect(readExcuse(null)).toEqual(none);
    expect(readExcuse({ active: { startDate: 'soon' }, partialDays: [{ date: 1 }] })).toEqual({
      ...none,
      active: true,
    });
  });
});
