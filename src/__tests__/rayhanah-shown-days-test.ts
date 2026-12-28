import { readExcuse, type HerDays } from '@/features/rayhanah/api/excused';
import { readRecord } from '@/features/rayhanah/api/record';
import { isFastExcused, restsFromFast } from '@/features/rayhanah/logic/fastExcuse';
import { pregnancyWeek } from '@/features/rayhanah/logic/record';
import { excuseAsShown, type CycleOp } from '@/features/rayhanah/logic/writes';
import { missedDays } from '@/features/salat/logic/calendar';

// P8-08: Salat, Fasting and Ramadan follow a change of hers that is not sent yet. Which prayers the first or last day
// excuses, once a prayer is named, stays the server's answer.

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));

const ALL = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const read = (day: string, res: object = {}): HerDays => {
  const full = {
    active: null,
    logs: [],
    excusedDays: [],
    partialDays: [],
    fastEpisodes: [],
    madhab: 'hanafi',
    madhabChosen: true,
    ...res,
  };
  return { ...readExcuse(full), discreet: false, day, record: readRecord(full) };
};
const start = (date: string, slot?: 'asr' | 'maghrib'): CycleOp => ({
  id: 's',
  kind: 'start',
  body: { date, type: 'hayd', ...(slot ? { startMark: { slot, prayed: false } } : {}) },
});
const end = (date: string, slot?: 'asr'): CycleOp => ({
  id: 'e',
  kind: 'end',
  body: { date, ...(slot ? { endMark: { slot, enough: true } } : {}) },
});
const dates = (d: HerDays) => d.excusedDays!.map((x) => x.date);

const RUNNING = {
  active: { type: 'hayd', startDate: '2027-02-13', dayCount: 3, maxDays: 10, lastExcusedDay: null },
  logs: [
    { _id: 'a', type: 'hayd', startDate: '2027-02-13', endDate: null, startMark: { slot: 'asr' } },
  ],
  excusedDays: [
    { date: '2027-02-13', excused: ['asr', 'maghrib', 'isha'] },
    { date: '2027-02-14', excused: ALL },
    { date: '2027-02-15', excused: ALL },
  ],
  fastEpisodes: [{ from: '2027-02-13', to: null }],
};

describe('a waiting change on the other screens', () => {
  it('nothing waits: the answer is used as it is', () => {
    const d = read('2027-02-15', RUNNING);
    expect(excuseAsShown(d, [], '2027-02-15')).toEqual({ ...d, unsettled: [] });
  });

  it('a start with no prayer named excuses that whole day, as on the server', () => {
    const d = excuseAsShown(read('2027-02-15'), [start('2027-02-15')], '2027-02-15');
    expect(d).toMatchObject({ active: true, activeStart: '2027-02-15', unsettled: [] });
    expect(d.excusedDays).toEqual([{ date: '2027-02-15', excused: ALL }]);
    expect(restsFromFast(d, '2027-02-15')).toBe(true);
  });

  it('with a prayer named the first day waits for the server; the days after it are excused', () => {
    const d = excuseAsShown(read('2027-02-13'), [start('2027-02-13', 'asr')], '2027-02-15');
    expect(d.unsettled).toEqual(['2027-02-13']);
    expect(dates(d)).toEqual(['2027-02-14', '2027-02-15']);
  });

  it('a start after Maghrib does not take that day\u2019s fast', () => {
    const d = excuseAsShown(read('2027-02-15'), [start('2027-02-15', 'maghrib')], '2027-02-16');
    expect(isFastExcused(d, '2027-02-15', '2027-02-16')).toBe(false);
    expect(isFastExcused(d, '2027-02-16', '2027-02-16')).toBe(true);
  });

  it('an end opens the prayers and fasts after it, and keeps what the server said of the days before', () => {
    const d = excuseAsShown(read('2027-02-15', RUNNING), [end('2027-02-14')], '2027-02-15');
    expect(d).toMatchObject({ active: false, activeStart: null, unsettled: [] });
    expect(d.excusedDays).toEqual(RUNNING.excusedDays.slice(0, 2));
    expect(restsFromFast(d, '2027-02-15')).toBe(false);
    expect(isFastExcused(d, '2027-02-15', '2027-02-15')).toBe(false);
  });

  it('an end with a prayer named: that day can be logged and is not called missed', () => {
    const d = excuseAsShown(read('2027-02-15', RUNNING), [end('2027-02-15', 'asr')], '2027-02-16');
    expect(d.unsettled).toEqual(['2027-02-15']);
    expect(dates(d)).toEqual(['2027-02-13', '2027-02-14']);
    const whole = new Set(['2027-02-14']);
    const counts = new Map([
      ['2027-02-15', 1],
      ['2027-02-12', 1],
    ]);
    expect(
      missedDays(
        counts,
        '2027-02-16',
        { whole, unsettled: d.unsettled, known: true },
        null,
        '2027-02-01'
      )
    ).toEqual(['2027-02-12']);
  });

  it('an added past period excuses its days', () => {
    const past: CycleOp = {
      id: 'p',
      kind: 'past',
      body: { startDate: '2027-01-10', endDate: '2027-01-12', today: '2027-02-15', type: 'hayd' },
    };
    const d = excuseAsShown(read('2027-02-15'), [past], '2027-02-15');
    expect(dates(d)).toEqual(['2027-01-10', '2027-01-11', '2027-01-12']);
    expect(d.active).toBe(false);
  });

  it('past the longest days with no choice made it asks, and goes on excusing', () => {
    const d = excuseAsShown(read('2027-02-01'), [start('2027-02-01')], '2027-02-11');
    expect(d.asksLastDay).toBe(true);
    expect(dates(d)).toHaveLength(11);
  });
});

describe('pregnancy mode', () => {
  it('is read from the server, with its date', () => {
    const on = { pregnancy: { active: true, dueDate: '2027-06-01', weeksAlong: 25 } };
    expect(readRecord(on).pregnancy).toEqual({ dueDate: '2027-06-01' });
    expect(readRecord({ pregnancy: { active: false, dueDate: null } }).pregnancy).toBeNull();
    expect(readRecord({}).pregnancy).toBeNull();
  });

  it('counts the week as the server does', () => {
    expect(pregnancyWeek('2027-06-01', '2027-06-01')).toBe(40);
    expect(pregnancyWeek('2027-06-01', '2027-05-31')).toBe(39);
    expect(pregnancyWeek('2027-06-01', '2027-02-15')).toBe(24);
    expect(pregnancyWeek('2027-06-01', '2027-07-30')).toBe(42);
    expect(pregnancyWeek(null, '2027-02-15')).toBeNull();
  });
});
