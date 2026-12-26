import type { HijriInputs, MoonSightingRecord } from '@bustandeen/core';

import { autoOffer } from '@/features/hijri/logic/autoOffer';
import { addDays } from '@/lib/days';

// When a person on their own Hijri setting is offered Automatic again. Umm al-Qura: Ramadan 1448 is 2027-02-08, Eid
// al-Fitr 2027-03-09, Dhul Hijjah 2027-05-07. Bangladesh is a day later here.

const rec = (hijriMonth: number, startDate: string, country = 'BD') =>
  ({ country, hijriYear: 1448, hijriMonth, startDate }) as MoonSightingRecord;
const RAJAB = rec(7, '2026-12-11');
const RAMADAN = rec(9, '2027-02-09');
const EID_10 = rec(10, '2027-03-10');
const EID_11 = rec(10, '2027-03-11');
const DHUL_HIJJAH = rec(12, '2027-05-08');
const inputs = (own: number | null, ...records: MoonSightingRecord[]): HijriInputs => ({
  manual: own !== null,
  userOffset: own ?? 0,
  country: 'BD',
  records,
});
/** The days Home shows the card, with its month. */
const homeDays = (i: HijriInputs, from: string, n: number) =>
  Array.from({ length: n }, (_, k) => addDays(from, k))
    .map((d) => [d.slice(5), autoOffer(i, d)?.homeMonth ?? null])
    .filter(([, m]) => m);

describe('who is offered Automatic', () => {
  it('only a person on their own setting, whose country has a recent announcement', () => {
    expect(autoOffer(inputs(0, RAJAB), '2026-12-21')).toMatchObject({ country: 'BD' });
    expect(autoOffer(inputs(null, RAJAB), '2026-12-21')).toBeNull();
    expect(autoOffer(inputs(0), '2026-12-21')).toBeNull();
    expect(autoOffer(inputs(0, rec(7, '2026-12-11', 'PK')), '2026-12-21')).toBeNull();
    expect(autoOffer({ ...inputs(0, RAJAB), country: null }, '2026-12-21')).toBeNull();
  });
  it('not once the last announcement is more than 90 days old', () => {
    expect(autoOffer(inputs(0, RAJAB), addDays('2026-12-11', 90))).not.toBeNull();
    expect(autoOffer(inputs(0, RAJAB), addDays('2026-12-11', 91))).toBeNull();
  });
});

describe('when Home shows it', () => {
  it('Ramadan: from the evening of 29 Shaʿbān to the 3rd, while the dates differ', () => {
    // The Islamic day is a date ahead after Maghrib, so 8 February is shown from the evening of the 7th.
    expect(homeDays(inputs(0, RAJAB, RAMADAN), '2027-01-20', 40)).toEqual([
      ['02-08', '1448-9'],
      ['02-09', '1448-9'],
      ['02-10', '1448-9'],
      ['02-11', '1448-9'],
    ]);
  });
  it('not on a forecast: it waits for the announcement', () => {
    // Without the Ramadan or Dhul Hijjah record the country's date is only expected.
    expect(homeDays(inputs(0, RAJAB), '2027-01-20', 40)).toEqual([]);
    expect(homeDays(inputs(0, RAMADAN, EID_10), '2027-04-20', 40)).toEqual([]);
    expect(autoOffer(inputs(0, RAJAB), '2027-02-08')).not.toBeNull(); // Settings still offers it
  });
  it('never when both give the same date', () => {
    expect(homeDays(inputs(-1, RAJAB, RAMADAN), '2027-01-20', 45)).toEqual([]);
  });
  it.each([
    ['29 days', EID_10, [], []],
    ['30 days', EID_11, ['03-10', '03-11', '03-12', '03-13'], ['1448-10']],
  ])(
    'own -1, right all Ramadan: %s, only once the announcement differs',
    (_n, eid, days, month) => {
      const shown = homeDays(inputs(-1, RAMADAN, eid), '2027-03-01', 30);
      expect(shown.map(([d]) => d)).toEqual(days);
      expect([...new Set(shown.map(([, m]) => m))]).toEqual(month);
    }
  );
  it('the possible 30th: the country still open, the own setting already past it', () => {
    const offer = autoOffer(inputs(0, RAMADAN), '2027-03-10');
    expect(offer).toMatchObject({
      homeMonth: '1448-10',
      auto: { open: 'thirtieth' },
      own: { open: 'maybeEid' },
    });
  });
  it('Dhul Hijjah: to the 8th, before ʿArafah', () => {
    const days = homeDays(inputs(0, EID_10, DHUL_HIJJAH), '2027-04-20', 40).map(([d]) => d);
    // Dhul Qaʿdah has 29 days here, so the evening of its 29th is already 1 Dhul Ḥijjah.
    expect(days[0]).toBe('05-08');
    expect(days.at(-1)).toBe('05-15');
    expect(days).toHaveLength(8);
  });
  it('in no other month', () => {
    const days = homeDays(inputs(1, RAJAB), '2026-12-11', 50);
    expect(days).toEqual([]);
  });
});
