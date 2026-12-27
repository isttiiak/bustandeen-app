import {
  recordShift,
  ummAlQura,
  type HijriInputs,
  type MoonSightingRecord,
} from '@bustandeen/core';

import { earlyEid, withAnswers } from '@/features/hijri/logic/answers';
import { mayBeEid, noFastSuggested, openDay, openRamadan } from '@/features/hijri/logic/openDay';
import { addDays } from '@/lib/days';

// The end of Ramadan before and after its announcement. Umm al-Qura's Ramadan 1448 is 2027-02-08 to 2027-03-08, 29 days;
// Bangladesh is a day later, so its 29th fast is 9 March and 10 March is the 30th fast or Eid.

const rec = (hijriMonth: number, startDate: string, hijriYear = 1448) =>
  ({ country: 'BD', hijriYear, hijriMonth, startDate }) as MoonSightingRecord;
const RAJAB = rec(7, '2026-12-11');
const RAMADAN = rec(9, '2027-02-09');
const EID_10 = rec(10, '2027-03-10');
const EID_11 = rec(10, '2027-03-11');
const inputs = (records: MoonSightingRecord[], own?: number): HijriInputs => ({
  manual: own !== undefined,
  userOffset: own ?? 0,
  country: 'BD',
  records,
});
/** Every open day from 1 March to 20 March 2027. */
const openDays = (i: HijriInputs) =>
  Array.from({ length: 20 }, (_, n) => addDays('2027-03-01', n))
    .map((d) => [d.slice(8), openDay(i, d)])
    .filter(([, o]) => o);

it('the Rajab record used here is a valid one, a day after Umm al-Qura', () => {
  expect(recordShift(RAJAB)).toBe(-1);
});

describe('which days are open', () => {
  it.each([
    ['no records: a day earlier, by Umm al-Qura', [], '09', '10'],
    ['Rajab only', [RAJAB], '10', '11'],
    ['Rajab and Ramadan', [RAJAB, RAMADAN], '10', '11'],
  ])('%s', (_name, records, thirtieth, eid) => {
    expect(openDays(inputs(records))).toEqual([
      [thirtieth, 'thirtieth'],
      [eid, 'maybeEid'],
    ]);
  });
  it.each([
    ['29 days (Shawwal on 10 March)', EID_10],
    ['30 days (Shawwal on 11 March)', EID_11],
  ])('none once announced: %s', (_name, shawwal) => {
    expect(openDays(inputs([RAJAB, RAMADAN, shawwal]))).toEqual([]);
  });
  it("another country's announcement settles nothing", () => {
    expect(openDays(inputs([RAMADAN, { ...EID_11, country: 'SA' }]))).toHaveLength(2);
  });
  it('the own adjustment is open until the country announces the same', () => {
    expect(openDays(inputs([RAMADAN], -1))).toEqual([
      ['10', 'thirtieth'],
      ['11', 'maybeEid'],
    ]);
    expect(openDays(inputs([RAMADAN, EID_10], -1))).toEqual([]);
    // The country fasts a 30th that the own adjustment calls Eid: not settled for this person.
    expect(openDays(inputs([RAMADAN, EID_11], -1))[0]).toEqual(['10', 'thirtieth']);
  });
  it('a 30-day month in Umm al-Qura is as open: its 30th is a forecast too', () => {
    // The next Ramadan that Umm al-Qura gives 30 days.
    let day = '2028-01-01';
    while (!(ummAlQura(day).month === 9 && ummAlQura(day).day === 30)) day = addDays(day, 1);
    expect(openDay(inputs([]), day)).toBe('thirtieth');
    expect(openDay(inputs([]), addDays(day, 1))).toBe('maybeEid');
    expect(openDay(inputs([]), addDays(day, -1))).toBeNull();
    const w = openRamadan(day, inputs([]));
    expect([w.active, w.todayNumber, w.days.length, w.possible30]).toEqual([true, 30, 30, day]);
  });
  it('no other month end is touched', () => {
    const open = Array.from({ length: 400 }, (_, n) => addDays('2026-03-25', n)).filter((d) =>
      openDay(inputs([]), d)
    );
    expect(open).toEqual(['2027-03-09', '2027-03-10']);
  });
});

describe('days with no sunnah fast suggested', () => {
  const none = (i: HijriInputs, from = '2027-03-09', n = 6) =>
    Array.from({ length: n }, (_, k) => addDays(from, k))
      .filter((d) => mayBeEid(i, d))
      .map((d) => d.slice(8));
  it('no records: also the day after, as the country may be a day behind Umm al-Qura', () => {
    expect(none(inputs([]))).toEqual(['09', '10', '11']);
    expect(none({ ...inputs([]), country: null })).toEqual(['09', '10', '11']);
  });
  it('Automatic with records: the open days only, then the announced Eid', () => {
    expect(none(inputs([RAJAB, RAMADAN]))).toEqual(['10', '11']);
    expect(none(inputs([RAMADAN, EID_10]))).toEqual(['10']);
    expect(none(inputs([RAMADAN, EID_11]))).toEqual(['11']);
  });
  it.each([-2, -1, 0, 1, 2])(
    "own adjustment %i: never on the country's Eid, before or after it is announced",
    (own) => {
      expect(none(inputs([RAMADAN], own))).toEqual(expect.arrayContaining(['10', '11']));
      expect(none(inputs([RAMADAN, EID_10], own))).toContain('10');
      expect(none(inputs([RAMADAN, EID_11], own))).toContain('11');
    }
  );
  it('Eid al-Adha and Tashrīq as announced, not a forecast', () => {
    const adha = rec(12, '2027-05-08');
    expect(none(inputs([adha], 1), '2027-05-15', 8)).toEqual(['17', '18', '19', '20']);
    // Arafah of someone who corrects a country without records stays suggested.
    expect(none(inputs([], -1), '2027-05-15', 8)).toEqual([]);
  });
  it('an ordinary week is untouched', () => {
    expect(none(inputs([RAJAB, RAMADAN], 1), '2027-03-15', 7)).toEqual([]);
  });
});

describe('Eid where the month began a day before Umm al-Qura', () => {
  const early = (i: HijriInputs, year = '2027') =>
    Array.from({ length: 365 }, (_, k) => addDays(`${year}-01-01`, k))
      .map((d) => [d, earlyEid(i, d)])
      .filter(([, e]) => e);
  const BOTH = [
    ['2027-03-08', 'fitr'], // Umm al-Qura's 29th fast
    ['2027-05-15', 'adha'], // Umm al-Qura's Arafah
  ];
  const ADHA = BOTH.slice(1);
  const answered = (month: number, start: string) =>
    withAnswers({ ...inputs([]), country: 'GB' }, [{ country: 'GB', year: 1448, month, start }]);

  it('one day for each Eid of the year, without records, answers or a country', () => {
    expect(early(inputs([]))).toEqual(BOTH);
    expect(early({ ...inputs([]), country: null })).toEqual(BOTH);
    expect(early(inputs([], -1))).toEqual(BOTH);
  });
  it('a 30-day Ramadan in Umm al-Qura: its 29th fast too, and the 30th stays as it was', () => {
    // Umm al-Qura's Ramadan 1447: 18 February to 19 March 2026.
    expect(early(inputs([]), '2026')[0]).toEqual(['2026-03-18', 'fitr']);
    expect(openDay(inputs([]), '2026-03-19')).toBe('thirtieth');
  });
  it('none once the month, or the Eid itself, is announced; a record of another country settles nothing', () => {
    // Bangladesh's Ramadan began a day late, so its Dhul Ḥijjah, three months on, cannot begin a day early.
    expect(early(inputs([RAMADAN]))).toEqual([]);
    expect(early(inputs([EID_10]))).toEqual([]);
    expect(early(inputs([RAMADAN, rec(12, '2027-05-08')]))).toEqual([]);
    expect(early({ ...inputs([RAMADAN]), country: 'GB' })).toEqual(BOTH);
  });
  it('a record with an impossible date settles nothing', () => {
    expect(early(inputs([rec(12, '2027-05-20')]))).toEqual(BOTH);
  });
  it('none once the person answered for it, or answered so that it cannot be', () => {
    expect(early(answered(9, '2027-02-08'))).toEqual(ADHA);
    // Shaʿbān from 10 January has 29 days at least, so Ramadan is not before 8 February.
    expect(early(answered(8, '2027-01-10'))).toEqual(ADHA);
    // From 9 January it can begin on the 7th.
    expect(early(answered(8, '2027-01-09'))).toEqual(BOTH);
  });
  it('no fast is suggested then, and the day itself is still called what it was', () => {
    const none = inputs([]);
    expect(noFastSuggested(none, '2027-05-15')).toBe(true);
    expect(noFastSuggested(none, '2027-05-14')).toBe(false);
    expect(mayBeEid(none, '2027-05-15')).toBe(false);
    expect(openDay(none, '2027-03-08')).toBeNull();
    // Announced: Arafah is suggested again.
    const known = inputs([rec(12, '2027-05-07')]);
    expect(noFastSuggested(known, '2027-05-15')).toBe(false);
    // Bangladesh, a day behind and not announced yet: its own Arafah stays suggested.
    expect(noFastSuggested(inputs([RAJAB, RAMADAN]), '2027-05-16')).toBe(false);
  });
});

describe('the Ramadan window', () => {
  const at = (day: string, i: HijriInputs) => {
    const w = openRamadan(day, i);
    return [w.active, w.todayNumber, w.days.length, w.days[0]?.date, w.possible30];
  };
  const waiting = inputs([RAJAB, RAMADAN]);
  it('has a possible 30th until it is announced, all month and on the day', () => {
    const rest = [30, '2027-02-09', '2027-03-10'];
    expect(at('2027-02-20', waiting)).toEqual([true, 12, ...rest]);
    expect(at('2027-03-09', waiting)).toEqual([true, 29, ...rest]);
    expect(at('2027-03-10', waiting)).toEqual([true, 30, ...rest]);
    expect(at('2027-03-11', waiting)[0]).toBe(false);
  });
  it('is 29 or 30 days once announced', () => {
    expect(at('2027-03-09', inputs([RAMADAN, EID_10]))).toEqual([true, 29, 29, '2027-02-09', null]);
    expect(at('2027-03-10', inputs([RAMADAN, EID_10]))[0]).toBe(false);
    expect(at('2027-03-10', inputs([RAMADAN, EID_11]))).toEqual([true, 30, 30, '2027-02-09', null]);
  });
});
