import {
  clampDebt,
  planDebtEdit,
  readNoteSeen,
  showCountingNote,
} from '@/features/salat/logic/debt';

// P4-07: the kaza debt count, ported from the website's salatHandlers.test.ts "the kaza debt count" and its guest
// case (v5.203.1), plus the digits a Bangla field shows.

describe('the kaza debt count', () => {
  it('is clamped to 0..9999', () => {
    expect(planDebtEdit('asr', 0, '12000', true)).toEqual({
      kind: 'set',
      prayer: 'asr',
      count: 9999,
    });
    expect(planDebtEdit('dhuhr', 0, '-5', true)).toEqual({ kind: 'none' }); // 0, already 0
    expect(planDebtEdit('fajr', 1, 'abc', true)).toEqual({ kind: 'set', prayer: 'fajr', count: 0 });
  });

  it('an unchanged count sends nothing, even for a guest', () => {
    expect(planDebtEdit('fajr', 1, '01', true)).toEqual({ kind: 'none' });
    expect(planDebtEdit('fajr', 1, '1', false)).toEqual({ kind: 'none' });
  });

  it('a guest who changes it is asked to sign in', () => {
    expect(planDebtEdit('fajr', 1, '5', false)).toEqual({ kind: 'guest' });
  });

  it('reads Bangla and Arabic-Indic digits', () => {
    expect(clampDebt('৫')).toBe(5);
    expect(clampDebt('১২')).toBe(12);
    expect(clampDebt('٣٤')).toBe(34);
    expect(clampDebt(' 7 ')).toBe(7);
    expect(planDebtEdit('isha', 3, '৩', true)).toEqual({ kind: 'none' });
  });
});

// P4-08: the one-time "counting can be turned off" note (P4 overview question 2).
describe('the counting note', () => {
  const base = {
    signedIn: true,
    counting: true,
    since: '2026-12-08',
    today: '2026-12-10',
    seen: false,
  };

  it('shows for a new debt record, once', () => {
    expect(showCountingNote(base)).toBe(true);
    expect(showCountingNote({ ...base, since: null })).toBe(true);
    expect(showCountingNote({ ...base, seen: true })).toBe(false);
  });

  it('not for an older record, a guest, or with counting off', () => {
    expect(showCountingNote({ ...base, since: '2026-11-25' })).toBe(false);
    expect(showCountingNote({ ...base, since: '2026-12-03' })).toBe(false); // 7 days
    expect(showCountingNote({ ...base, signedIn: false })).toBe(false);
    expect(showCountingNote({ ...base, counting: false })).toBe(false);
  });

  it('reads the closed list safely', () => {
    expect(readNoteSeen(undefined)).toEqual([]);
    expect(readNoteSeen('not json')).toEqual([]);
    expect(readNoteSeen('["a",3,"b"]')).toEqual(['a', 'b']);
  });
});
