import { haramFast } from '@bustandeen/core';

import { hijriDayOfFast } from '@/features/fasting/store';
import { applyHijriChoice } from '@/features/hijri/logic/inputs';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// The Hijri date sent with a fast, and whether that day is ḥarām to fast, when the person's own adjustment is two
// days (D42, core 0.13.0). By Umm al-Qura, Eid al-Fitr 1448 is 2027-03-09 and Eid al-Adha is 2027-05-16.
const clear = () => {
  prefStore.remove(PREF_KEYS.hijriOffset);
  prefStore.remove(PREF_KEYS.hijriManual);
};
beforeEach(clear);
afterEach(clear);

const isHaram = (date: string) => haramFast(hijriDayOfFast(date)) !== null;

describe('the Hijri date of a fast at two days either way', () => {
  it.each([
    [-2, '2027-03-11', '2027-05-18', ['2027-05-19', '2027-05-20', '2027-05-21']],
    [2, '2027-03-07', '2027-05-14', ['2027-05-15', '2027-05-16', '2027-05-17']],
  ])('%i: both Eids and Tashrīq follow the choice', (offset, fitr, adha, tashriq) => {
    applyHijriChoice(prefStore, offset);
    // The day after a 29th fast may be the 30th: the choice names it, but no announcement has made it certain.
    expect(hijriDayOfFast(fitr)).toEqual({ year: 1448, month: 10, day: 1, certain: false });
    expect(hijriDayOfFast(adha)).toEqual({ year: 1448, month: 12, day: 10, certain: true });
    expect(tashriq.map((d) => hijriDayOfFast(d).day)).toEqual([11, 12, 13]);
    for (const day of [fitr, adha, ...tashriq]) expect(isHaram(day)).toBe(true);
    // The Eid of plain Umm al-Qura is an ordinary day for this person.
    expect(isHaram('2027-03-09')).toBe(false);
  });
});
