import { fastsToMakeUp } from '@/features/fasting/logic/fastsToMakeUp';

// The website's own cases (web `utils/fastsToMakeUp.test.ts`, v5.237.0), so both count the same.

// Ramadan 1448 as 8 February to 9 March 2027, and 1449 from 28 January 2028.
const inRamadan = (d: string) =>
  (d >= '2027-02-08' && d <= '2027-03-09') || (d >= '2028-01-28' && d <= '2028-02-25');
const of = (over: Partial<Parameters<typeof fastsToMakeUp>[0]>) =>
  fastsToMakeUp({
    episodes: [],
    entered: 0,
    madeUp: 0,
    madeUpDates: [],
    today: '2027-06-01',
    inRamadan,
    ...over,
  });
const PERIOD = { from: '2027-02-15', to: '2027-02-21' };

describe('fasts to make up', () => {
  it('lists her days of Ramadan only', () => {
    const r = of({ episodes: [{ from: '2027-03-06', to: '2027-03-12' }] });
    expect(r.dates.map((d) => d.date)).toEqual([
      '2027-03-06',
      '2027-03-07',
      '2027-03-08',
      '2027-03-09',
    ]);
    expect(r.left).toBe(4);
    // One that began in Sha'ban: from the first day of Ramadan.
    expect(of({ episodes: [{ from: '2027-02-04', to: '2027-02-10' }] }).left).toBe(3);
  });

  it('follows a corrected period, and is empty once it is removed', () => {
    expect(of({ episodes: [PERIOD] }).left).toBe(7);
    expect(of({ episodes: [{ ...PERIOD, to: '2027-02-19' }] }).left).toBe(5);
    expect(of({ episodes: [] }).left).toBe(0);
  });

  it('adds the entered number, which made-up fasts settle first', () => {
    const r = of({
      episodes: [PERIOD],
      entered: 3,
      madeUp: 4,
      madeUpDates: ['2027-04-01', '2027-04-05', '2027-04-08', '2027-04-12'],
    });
    expect(r).toMatchObject({ owed: 10, enteredLeft: 0, left: 6 });
    expect(r.dates.filter((d) => d.done).map((d) => d.date)).toEqual(['2027-02-15']);
  });

  it('3 entered, 7 from her periods and 5 made up leaves 5, not 0', () => {
    const madeUpDates = [1, 2, 3, 4, 5].map((n) => `2027-04-0${n}`);
    expect(of({ episodes: [PERIOD], entered: 3, madeUp: 5, madeUpDates })).toMatchObject({
      owed: 10,
      left: 5,
    });
  });

  it('fasts made up before the list begins belong to the entered number, never to a date', () => {
    const r = of({ episodes: [PERIOD], entered: 3, madeUp: 9, madeUpDates: [] });
    expect(r).toMatchObject({ enteredLeft: 0, left: 7 });
  });

  it('a fast cannot make up a day that came after it', () => {
    const r = of({ episodes: [PERIOD], madeUp: 1, madeUpDates: ['2027-02-03'] });
    expect(r.left).toBe(7);
  });

  it('a running period counts up to today, or not at all when it must stay unseen', () => {
    const episodes = [{ from: '2027-02-15', to: null }];
    expect(of({ episodes, today: '2027-02-17' }).left).toBe(3);
    expect(of({ episodes, today: '2027-02-17', running: false }).left).toBe(0);
  });

  it('two overlapping periods name a day once, and another Ramadan is counted too', () => {
    const r = of({
      episodes: [
        PERIOD,
        { from: '2027-02-20', to: '2027-02-22' },
        { from: '2028-02-01', to: '2028-02-01' },
      ],
      today: '2028-06-01',
    });
    expect(r.dates).toHaveLength(9);
  });

  it('for everyone else it is the entered number alone, never below zero', () => {
    expect(of({ entered: 6, madeUp: 2 })).toMatchObject({ owed: 6, left: 4 });
    expect(of({ entered: 6, madeUp: 9 }).left).toBe(0);
  });
});
