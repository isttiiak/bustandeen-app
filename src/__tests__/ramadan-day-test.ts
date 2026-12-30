import {
  dayPart,
  khatamPace,
  pagesRead,
  skyAt,
  stepNow,
  type PartTimes,
} from '@/features/fasting/logic/ramadanDay';
import { TOTAL_AYAT } from '@/features/quran/logic/ayahRanges';

// "Your Ramadan day": which part of the day the page shows, the sun's place, and the pages that finish a khatam by Eid.

const at = (day: number, h: number, m = 0) => new Date(2027, 1, day, h, m);
const times = (day: number): PartTimes => ({
  sehri: at(day, 5, 11),
  fajr: at(day, 5, 14),
  maghrib: at(day, 17, 58),
});

describe('the part of the day', () => {
  it.each([
    [0, 30, 'night'],
    [3, 40, 'night'],
    [3, 41, 'suhoor'],
    [5, 10, 'suhoor'],
    [5, 11, 'day'],
    [5, 13, 'day'],
    [5, 14, 'day'],
    [17, 27, 'day'],
    [17, 28, 'iftar'],
    [17, 57, 'iftar'],
    [17, 58, 'night'],
    [23, 59, 'night'],
  ])('at %i:%i it is %s', (h, m, part) => expect(dayPart(at(17, h, m), times(17))).toBe(part));

  it('has one step each; the night turns to tahajjud once tarawih is logged', () => {
    expect(stepNow('night', false)).toBe('tarawih');
    expect(stepNow('night', true)).toBe('tahajjud');
    expect(stepNow('suhoor', true)).toBe('suhoor');
    expect(stepNow('day', false)).toBe('quran');
    expect(stepNow('iftar', false)).toBe('iftar');
  });
});

describe('the sky', () => {
  const sky = (d: Date) => skyAt(d, times(17), times(16), times(18));
  it("is the fast from suhoor's end to Maghrib, and the night on both sides of it", () => {
    expect(sky(at(17, 5, 11))).toEqual({ at: 0, night: false });
    const noon = sky(at(17, 11, 34))!;
    expect(noon.night).toBe(false);
    expect(noon.at).toBeCloseTo(0.5, 2);
    expect(sky(at(17, 17, 58))).toEqual({ at: 0, night: true });
    expect(sky(at(17, 5, 10))!.night).toBe(true);
    expect(sky(at(17, 5, 10))!.at).toBeGreaterThan(0.99);
  });
  it('is left out when the night has no other end', () => {
    expect(skyAt(at(17, 20), times(17), times(16), null)).toBeNull();
    expect(skyAt(at(17, 2), times(17), null, times(18))).toBeNull();
  });
});

describe('the khatam by Eid', () => {
  it('counts whole pages: page 1 is al-Fātiḥah, page 2 the first five āyāt of al-Baqarah', () => {
    expect([0, 6, 7, 11, 12].map(pagesRead)).toEqual([0, 0, 1, 1, 2]);
    expect(pagesRead(TOTAL_AYAT - 1)).toBe(603);
    expect(pagesRead(TOTAL_AYAT)).toBe(604);
  });
  it('shares what is left over the days left, 604 pages over 29 days being 21', () => {
    expect(khatamPace(0, 0, 29)).toEqual({ target: 21, done: 0 });
    expect(khatamPace(0, 0, 0)).toEqual({ target: 604, done: 0 });
  });
  it('reading today fills today and does not move its target', () => {
    expect(khatamPace(7, 7, 29)).toEqual({ target: 21, done: 1 });
    expect(khatamPace(12, 12, 29)).toEqual({ target: 21, done: 2 });
    expect(khatamPace(3000, 3000, 29)).toEqual({ target: 21, done: 21 });
  });
  it('pages missed on earlier days are shared over the rest', () => {
    expect(khatamPace(0, 0, 10).target).toBe(61);
  });
  it('a khatam begun again today does not count below zero', () => {
    expect(khatamPace(0, 40, 29)).toEqual({ target: 21, done: 0 });
  });
});
