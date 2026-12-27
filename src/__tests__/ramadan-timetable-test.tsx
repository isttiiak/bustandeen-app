import {
  calcPrayerTimesForDay,
  fastDate,
  loadZoneLookup,
  setCalcMethod,
  type MoonSightingRecord,
} from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { RamadanTimetable } from '@/features/fasting/components/Timetable';
import { useRamadanBasis, useRamadanWindow } from '@/features/fasting/hooks/useFastDayRule';
import { timetableRows, timetableTens } from '@/features/fasting/logic/timetable';
import type { Answer } from '@/features/hijri/logic/answers';
import { openRamadan } from '@/features/hijri/logic/openDay';
import { chooseHijri } from '@/features/hijri/store';
import { clearPlace, savePlace, useSavedPlace } from '@/features/place/store';
import { bumpPrayerSettings } from '@/features/prayer-times/settingsStore';
import { setLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// P7-19: the month timetable. Umm al-Qura's Ramadan 1448 is 2027-02-08 to 2027-03-08; Bangladesh is a day later, so its
// 29th fast is 9 March and 10 March is the 30th fast or Eid. The phone is on Dhaka's clock (jest.globalSetup).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/auth/store', () => ({
  useAuth: () => ({ status: 'guest', user: null }),
  authStore: () => ({ get: () => ({ status: 'guest' }), subscribe: () => () => true }),
}));

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
const NEW_YORK = { latitude: 40.7128, longitude: -74.006, name: 'New York, United States' };
const KUALA_LUMPUR = { latitude: 3.139, longitude: 101.6869, name: 'Kuala Lumpur, Malaysia' };
const ISTANBUL = { latitude: 41.0082, longitude: 28.9784, name: 'Istanbul, Türkiye' };
const LONGYEARBYEN = { latitude: 78.2232, longitude: 15.6267, name: 'Longyearbyen, Norway' };

const rec = (hijriMonth: number, startDate: string) =>
  ({ country: 'BD', hijriYear: 1448, hijriMonth, startDate }) as MoonSightingRecord;
const RAJAB = rec(7, '2026-12-11');
const RAMADAN = rec(9, '2027-02-09');
const records = (...r: MoonSightingRecord[]) =>
  prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify(r));
const answers = (...a: Answer[]) => prefStore.setString(PREF_KEYS.hijriAnswers, JSON.stringify(a));

const onSetPlace = jest.fn();
/** The card as the Ramadan page wires it. */
function Page({ lang }: { lang: 'en' | 'bn' }) {
  const today = fastDate(new Date());
  const month = useRamadanWindow(today, true)!;
  const basis = useRamadanBasis(month);
  return (
    <RamadanTimetable
      month={month}
      today={today}
      basis={basis}
      place={useSavedPlace()?.name ?? null}
      onSetPlace={onSetPlace}
      lang={lang}
    />
  );
}
async function open(instant: string, { all = true, lang = 'en' as 'en' | 'bn' } = {}) {
  jest.setSystemTime(new Date(instant));
  setLang(lang);
  await render(<Page lang={lang} />);
  if (!all) return;
  for (const from of [1, 11, 21]) {
    const ten = screen.getByTestId(`timetable-ten-${from}`);
    if (!ten.props.accessibilityState.expanded) await fireEvent.press(ten);
  }
}
const label = (fast: number) =>
  screen.getByTestId(`timetable-${fast}`).props.accessibilityLabel as string;
const shown = () =>
  Array.from({ length: 31 }, (_, n) => n).filter((n) => screen.queryByTestId(`timetable-${n}`));
const todays = () => shown().filter((n) => label(n).includes('Today'));
const has = (id: string) => screen.queryByTestId(id) !== null;
/** Core's time on the place's clock, worked out here without the app's code. */
const clock = (d: Date, timeZone: string) =>
  d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone });

beforeAll(async () => {
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  savePlace(DHAKA);
  await loadZoneLookup();
});
afterAll(() => {
  jest.useRealTimers();
  clearPlace();
  setLang('en');
});
beforeEach(() => {
  onSetPlace.mockClear();
  for (const k of [PREF_KEYS.moonSighting, PREF_KEYS.hijriAnswers]) prefStore.remove(k);
  chooseHijri(null);
  prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
  prefStore.remove(PREF_KEYS.calcMethod);
  savePlace(DHAKA);
});

describe('29 and 30 days', () => {
  it('until Shawwal is announced: 29 fasts, and the 30th as its own conditional row', async () => {
    records(RAJAB, RAMADAN);
    await open('2027-02-20T13:00:00+06:00');
    expect(shown()).toHaveLength(30);
    expect(label(29)).toMatch(/^Fast 29, Tuesday,? 9 March/);
    expect(label(30)).toMatch(/^If Ramadan has 30 days, Fast 30, Wednesday,? 10 March/);
    expect(label(30)).toContain('This day may be Eid instead');
    expect(screen.getByText('Fasts 21 to 29')).toBeTruthy();
    // Only that row speaks of Eid.
    expect(screen.getAllByText(/Eid/)).toHaveLength(1);
  });
  it('announced at 30 days: the 30th is a fast like the others', async () => {
    records(RAJAB, RAMADAN, rec(10, '2027-03-11'));
    await open('2027-03-10T13:00:00+06:00');
    expect(shown()).toHaveLength(30);
    expect(label(30)).toMatch(/^Fast 30, .*Today/);
    expect(screen.queryByText(/Eid|If Ramadan has/)).toBeNull();
    expect(screen.getByText('Fasts 21 to 30')).toBeTruthy();
  });
  it('announced at 29 days: no 30th row at all', async () => {
    records(RAJAB, RAMADAN, rec(10, '2027-03-10'));
    await open('2027-03-09T21:00:00+06:00');
    expect(shown()).toHaveLength(29);
    expect(screen.queryByText(/Eid|If Ramadan has/)).toBeNull();
  });
  it('on the open day itself the row says it is the 30th fast or Eid', async () => {
    records(RAJAB, RAMADAN);
    await open('2027-03-10T10:00:00+06:00', { all: false });
    expect(shown()).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
    expect(todays()).toEqual([30]);
    expect(label(30)).toMatch(/^If Ramadan has 30 days, .*Today.*may be Eid instead/);
  });
});

describe('what the dates rest on', () => {
  it('no record: Umm al-Qura, and said to be expected', async () => {
    await open('2027-01-20T13:00:00+06:00');
    expect(label(1)).toMatch(/8 February/);
    expect(has('timetable-expected')).toBe(true);
    expect(screen.getByText('Expected dates')).toBeTruthy();
  });
  it('an earlier record only: a forecast, still expected', async () => {
    records(RAJAB);
    await open('2027-01-20T13:00:00+06:00');
    expect(label(1)).toMatch(/9 February/);
    expect(has('timetable-expected')).toBe(true);
    expect(screen.getByText(/may still change by a day/)).toBeTruthy();
  });
  it.each([
    ['on its first day', '2027-02-09T13:00:00+06:00', true],
    ['from the second fast', '2027-02-10T00:05:00+06:00', false],
    ['in the middle of the month', '2027-02-24T13:00:00+06:00', false],
  ])('never announced: whether the start may still change, %s', async (_name, at, mayChange) => {
    records(RAJAB);
    await open(at);
    expect(label(1)).toMatch(/9 February/);
    expect(has('timetable-expected')).toBe(true);
    expect(screen.getByText(/^Based on the latest moon sighting in Bangladesh\./)).toBeTruthy();
    expect(screen.queryByText(/may still change by a day/) !== null).toBe(mayChange);
  });
  it.each([
    ['2027-01-20T12:00:00Z', true],
    ['2027-02-24T12:00:00Z', false],
  ])("worked out from the person's earlier answer, at %s", async (at, mayChange) => {
    savePlace(LONDON);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    answers({ country: 'GB', year: 1448, month: 8, start: '2027-01-10' });
    await open(at);
    expect(screen.getByText(/^Worked out from your last answer\./)).toBeTruthy();
    expect(screen.queryByText(/may still change by a day/) !== null).toBe(mayChange);
  });
  it('Ramadan announced: no longer expected', async () => {
    records(RAJAB, RAMADAN);
    await open('2027-02-08T21:00:00+06:00');
    expect(has('timetable-expected')).toBe(false);
    expect(screen.getByText(/^As announced after the moon sighting in/)).toBeTruthy();
  });
  it("the person's own answer moves the month, and counts as known", async () => {
    savePlace(LONDON);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    answers({ country: 'GB', year: 1448, month: 9, start: '2027-02-09' });
    await open('2027-02-20T12:00:00Z');
    expect(label(1)).toMatch(/9 February/);
    expect(has('timetable-expected')).toBe(false);
    expect(screen.getByText('By your answer.')).toBeTruthy();
    expect(label(30)).toMatch(/^If Ramadan has 30 days/);
  });
  it('their answer for Eid settles the 30th', async () => {
    savePlace(LONDON);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    answers(
      { country: 'GB', year: 1448, month: 9, start: '2027-02-08' },
      { country: 'GB', year: 1448, month: 10, start: '2027-03-10' }
    );
    await open('2027-03-09T20:00:00Z');
    expect(label(30)).toMatch(/^Fast 30, Tuesday,? 9 March/);
    expect(screen.queryByText(/Eid|If Ramadan has/)).toBeNull();
  });
  it('their own day adjustment moves the month and stays expected', async () => {
    chooseHijri(-1);
    await open('2027-02-20T13:00:00+06:00');
    expect(label(1)).toMatch(/9 February/);
    expect(has('timetable-expected')).toBe(true);
  });
});

describe("an announced Eid that the person's own dates do not follow", () => {
  it('beside an answer that does not fit it: that day says it may be Eid', async () => {
    savePlace(LONDON);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    answers({ country: 'GB', year: 1448, month: 9, start: '2027-02-09' });
    records({ ...rec(10, '2027-03-09'), country: 'GB' });
    await open('2027-03-08T12:00:00Z');
    expect(label(29)).toMatch(/^Fast 29, .*9 March.*may be Eid instead/);
    expect(label(28)).not.toMatch(/Eid/);
  });
  it('beside an own setting of -2: the same', async () => {
    chooseHijri(-2);
    records(RAJAB, RAMADAN, rec(10, '2027-03-10'));
    await open('2027-03-09T13:00:00+06:00');
    expect(label(29)).toMatch(/^Fast 29, .*10 March.*may be Eid instead/);
    expect(label(28)).not.toMatch(/Eid/);
  });
});

describe('the times', () => {
  const expectCore = (fast: number, date: string, p: typeof DHAKA, zone: string) => {
    const { sehri, maghrib } = calcPrayerTimesForDay(p.latitude, p.longitude, date);
    expect(label(fast)).toContain(
      `Suhoor ends ${clock(sehri, zone)}, Iftar ${clock(maghrib, zone)}`
    );
  };
  it("are core's for the place, method and safe side, on every row", async () => {
    records(RAJAB, RAMADAN);
    await open('2027-02-20T13:00:00+06:00');
    // Written out once, so a change in core shows here: 3 minutes before Fajr, 3 after sunset.
    expect(label(1)).toContain('Suhoor ends 05:16 AM, Iftar 05:53 PM');
    const w = openRamadan('2027-02-20', {
      manual: false,
      userOffset: 0,
      country: 'BD',
      records: [RAJAB, RAMADAN],
    });
    for (const d of w.days) expectCore(d.dayNumber, d.date, DHAKA, 'Asia/Dhaka');
    expect(screen.getByTestId('timetable-method')).toHaveTextContent(
      /^Method: University of Islamic Sciences, Karachi\. A printed local timetable may differ/
    );
  });
  it('Bangladesh: says the minutes on the safe side, and they are the ones on every day', async () => {
    records(RAJAB, RAMADAN);
    await open('2027-02-20T13:00:00+06:00');
    expect(screen.getByTestId('timetable-safety')).toHaveTextContent(
      'In Bangladesh, suhoor here ends 3 minutes before Fajr, and iftar is 3 minutes after sunset, as a precaution.'
    );
    for (let day = 0; day < 30; day += 1) {
      const date = addDays('2027-02-09', day);
      const t = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, date);
      expect([date, +t.fajr - +t.sehri]).toEqual([date, 3 * 60_000]);
      expect([date, +t.maghrib - +t.sunset]).toEqual([date, 3 * 60_000]);
    }
    await screen.unmount();
    await open('2027-02-20T13:00:00+06:00', { lang: 'bn' });
    expect(screen.getByTestId('timetable-safety')).toHaveTextContent(
      /ফজরের ৩ মিনিট আগে.*৩ মিনিট পরে/
    );
  });
  it('says no such minutes for another method, nor for another country', async () => {
    records(RAJAB, RAMADAN);
    await open('2027-02-20T13:00:00+06:00');
    await act(async () => {
      setCalcMethod('MuslimWorldLeague');
      bumpPrayerSettings();
    });
    expect(has('timetable-safety')).toBe(false);
    prefStore.remove(PREF_KEYS.calcMethod);
    for (const place of [LONDON, NEW_YORK, KUALA_LUMPUR, ISTANBUL]) {
      await act(async () => savePlace(place));
      expect([place.name, has('timetable-safety')]).toEqual([place.name, false]);
    }
  });
  it('follow a clock change inside the month: New York, 8 March 2026', async () => {
    savePlace(NEW_YORK);
    prefStore.setString(PREF_KEYS.hijriCountry, 'US');
    await open('2026-02-25T17:00:00Z');
    expect(label(1)).toMatch(/18 February/);
    expect(label(18)).toMatch(/7 March/);
    expect(label(19)).toMatch(/8 March/);
    for (const [n, date] of [
      [18, '2026-03-07'],
      [19, '2026-03-08'],
    ] as const)
      expectCore(n, date, NEW_YORK, 'America/New_York');
    // An hour later on the clock overnight, not on the sun.
    const iftar = (n: number) => /Iftar (\d\d):(\d\d) PM/.exec(label(n))!.slice(1).map(Number);
    const minutes = ([h, m]: number[]) => h! * 60 + m!;
    const jump = minutes(iftar(19)) - minutes(iftar(18));
    expect(jump).toBeGreaterThanOrEqual(60);
    expect(jump).toBeLessThanOrEqual(62);
  });
  it('turn at once, name and times, with the method and with the place', async () => {
    records(RAJAB, RAMADAN);
    await open('2027-02-20T13:00:00+06:00');
    const before = label(12);
    await act(async () => {
      setCalcMethod('MuslimWorldLeague');
      bumpPrayerSettings();
    });
    expect(screen.getByTestId('timetable-method')).toHaveTextContent(
      /^Method: Muslim World League/
    );
    expectCore(12, '2027-02-20', DHAKA, 'Asia/Dhaka');
    expect(label(12)).not.toBe(before);
    prefStore.remove(PREF_KEYS.calcMethod);
    await act(async () => savePlace(LONDON));
    expect(screen.getByTestId('timetable-for')).toHaveTextContent(/1448 AH · London/);
    expect(screen.getByTestId('timetable-method')).not.toHaveTextContent(/Karachi|World League/);
  });
  it('far north: a day without a sunset has a dash and a reason, the others their times', async () => {
    savePlace(LONGYEARBYEN);
    prefStore.setString(PREF_KEYS.hijriCountry, 'NO');
    await open('2027-02-20T12:00:00Z');
    expect(shown()).toHaveLength(30);
    expect(label(1)).toContain('there is no time to show');
    expect(label(30)).toMatch(/Suhoor ends \d\d:\d\d/);
    expect(has('timetable-no-sun')).toBe(true);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/Invalid|NaN/);
  });
  it('without a place: what is needed and the way to it, and no rows', async () => {
    clearPlace();
    await open('2027-02-20T13:00:00+06:00', { all: false });
    expect(shown()).toEqual([]);
    expect(screen.getByText(/Set your location to see the month/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('timetable-set-place'));
    expect(onSetPlace).toHaveBeenCalledTimes(1);
  });
});

describe("today's row", () => {
  beforeEach(() => records(RAJAB, RAMADAN));
  it.each([
    ['a minute before midnight', '2027-02-19T23:59:00+06:00', 11],
    ['midnight', '2027-02-20T00:00:00+06:00', 12],
    ['before suhoor ends', '2027-02-20T04:30:00+06:00', 12],
    ['before Maghrib', '2027-02-20T17:55:00+06:00', 12],
    // The Hijri date has turned; the fast is still that date's.
    ['after Maghrib', '2027-02-20T18:10:00+06:00', 12],
  ])('%s', async (_name, instant, fast) => {
    await open(instant);
    expect(todays()).toEqual([fast]);
  });
  it("is by the place's date, not the phone's", async () => {
    savePlace(NEW_YORK);
    prefStore.setString(PREF_KEYS.hijriCountry, 'US');
    // 09:00 on the 21st in Dhaka, 22:00 on the 20th in New York: Umm al-Qura's 13th.
    await open('2027-02-21T09:00:00+06:00');
    expect(todays()).toEqual([13]);
  });
  it('none on the evening before the first fast', async () => {
    await open('2027-02-08T21:00:00+06:00');
    expect(todays()).toEqual([]);
  });
});

describe('the tens', () => {
  it.each([
    ['before the month', '2027-02-01', [1, 10]],
    ['fast 10', '2027-02-18', [1, 10]],
    ['fast 11', '2027-02-19', [11, 20]],
    ['fast 29', '2027-03-09', [21, 30]],
  ])('%s: that ten is open, and the others open with a tap', async (_n, day, [a, b]) => {
    records(RAJAB, RAMADAN);
    await open(`${day}T13:00:00+06:00`, { all: false });
    expect([shown()[0], shown().at(-1), shown().length]).toEqual([a, b, 10]);
    await fireEvent.press(screen.getByTestId(`timetable-ten-${a}`));
    expect(shown()).toEqual([]);
  });
  it('the next ten opens by itself when the day turns', () => {
    const w = openRamadan('2027-02-18', {
      manual: false,
      userOffset: 0,
      country: 'BD',
      records: [RAJAB, RAMADAN],
    });
    const at = (d: string) => timetableTens(w, d).findIndex((x) => x.current);
    expect(['2027-02-18', '2027-02-19', '2027-03-01', '2027-03-12'].map(at)).toEqual([0, 1, 2, 2]);
    expect(
      timetableRows(
        w,
        '2027-02-18',
        () => null,
        () => false
      ).map((r) => r.when)
    ).toEqual([...Array(9).fill('past'), 'today', ...Array(20).fill('ahead')]);
  });
});

it('Bangla: digits, words and nothing left over', async () => {
  records(RAJAB, RAMADAN);
  await open('2027-02-20T13:00:00+06:00', { lang: 'bn' });
  expect(label(12)).toContain('রোজা ১২');
  expect(label(12)).toContain(`${digits('05:09', 'bn')} AM`);
  expect(screen.getByText('রোজা ১১ থেকে ২০')).toBeTruthy();
  const all = JSON.stringify(screen.toJSON());
  expect(all).not.toMatch(/undefined|\{\{|"ramadan\.\w+"/);
});
