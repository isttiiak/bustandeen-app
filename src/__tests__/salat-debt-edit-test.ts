import { clampDebt, planDebtEdit } from '@/features/salat/logic/debt';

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
