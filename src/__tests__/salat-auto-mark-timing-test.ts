import { calcPrayerTimesForDay, loadZoneLookup, setDayStartModeLocal } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import { fetchSalatAnalytics, fetchSalatLog } from '@/features/salat/api/salat';
import {
  autoMarkAt,
  closedPrayers,
  salatDayQuery,
  salatToday,
  salatWindow,
} from '@/features/salat/logic/salatDay';
import { journeyDayOn, parseTrip, savedTrip, type Trip } from '@/features/salat/logic/trip';
import { api } from '@/lib/api';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { answerSettingsFresh } from '@/sync/settingsFresh';

// P4-14 row 21: what the app tells the server for "Auto-mark prayers". The cases are the website's own
// (`utils/autoMarkTimes.test.ts`, web b0461de5): a prayer may be marked Done when its time has ended.

jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const request = api.request as jest.Mock;

const DHAKA = { latitude: 23.81, longitude: 90.41, name: 'Dhaka, Bangladesh' };
const MIN = 60_000;
const after = (d: Date, min = 1) => new Date(d.getTime() + min * MIN);
const before = (d: Date, min = 1) => after(d, -min);
const times = (day: string) => calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, day);
const journey = (more = {}) =>
  JSON.stringify({ active: true, startedAt: '2026-12-13', school: 'majority', ...more });
const trip = (more = {}): Trip => parseTrip(journey(more))!;
const ctx = (t: Trip | null, fresh = true) => ({ trip: t, fresh });
let today: ReturnType<typeof times>;
let tomorrow: ReturnType<typeof times>;

beforeEach(async () => {
  request.mockReset();
  answerSettingsFresh(async () => true);
  setDayStartModeLocal('fajr');
  savePlace(DHAKA);
  await loadZoneLookup();
  today = times('2026-12-14');
  tomorrow = times('2026-12-15');
  prefStore.remove(PREF_KEYS.musafir);
  prefStore.setString(PREF_KEYS.prefsUid, 'A');
});
afterAll(() => clearPlace());

describe('the prayers whose time is over', () => {
  it.each<[string, () => Date, string[]]>([
    ['before sunrise', () => before(today.sunrise), []],
    ['after sunrise', () => after(today.sunrise), ['fajr']],
    ['before Asr', () => before(today.asr), ['fajr']],
    ['after Asr begins', () => after(today.asr), ['fajr', 'dhuhr']],
    ['10 minutes before sunset: Asr is open', () => before(today.sunset, 10), ['fajr', 'dhuhr']],
    ['after sunset', () => after(today.sunset), ['fajr', 'dhuhr', 'asr']],
    ['after Isha begins', () => after(today.isha), ['fajr', 'dhuhr', 'asr', 'maghrib']],
    ['before the next Fajr', () => before(tomorrow.fajr), ['fajr', 'dhuhr', 'asr', 'maghrib']],
    ['after it, a new date', () => after(tomorrow.fajr), []],
  ])('%s', (_name, now, closed) => {
    expect(closedPrayers(now(), null)).toEqual(closed);
  });

  it.each(['fajr', 'midnight', 'maghrib'] as const)(
    'the day setting changes nothing (%s; rule 5)',
    (mode) => {
      setDayStartModeLocal(mode);
      expect(closedPrayers(after(today.isha), null)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib']);
      expect(closedPrayers(after(tomorrow.fajr), null)).toEqual([]);
    }
  );

  it('Isha is marked at the next Fajr, also after midnight', () => {
    expect(autoMarkAt('isha', after(today.isha), null)).toEqual(tomorrow.fajr);
    const night = before(tomorrow.fajr, 120);
    expect(salatToday(night)).toBe('2026-12-14');
    expect(autoMarkAt('isha', night, null)).toEqual(tomorrow.fajr);
  });

  it('nothing without a place', () => {
    clearPlace();
    expect(closedPrayers(after(today.isha), null)).toEqual([]);
    expect(autoMarkAt('fajr', after(today.isha), null)).toBeNull();
  });
});

describe('on a journey', () => {
  it('a prayer that may still be joined to the next waits for its time to end', () => {
    expect(closedPrayers(after(today.asr), trip())).toEqual(['fajr']);
    expect(closedPrayers(after(today.sunset), trip())).toEqual(['fajr', 'dhuhr', 'asr']);
    expect(closedPrayers(after(today.isha), trip())).toEqual(['fajr', 'dhuhr', 'asr']);
    expect(autoMarkAt('maghrib', after(today.isha), trip())).toEqual(tomorrow.fajr);
    expect(salatDayQuery(after(today.isha), ctx(trip())).travel).toBe('1');
  });

  it('where joining is not followed, each ends in its own time', () => {
    const hanafi = trip({ school: 'hanafi' });
    expect(closedPrayers(after(today.isha), hanafi)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib']);
    expect(salatDayQuery(after(today.isha), ctx(hanafi)).travel).toBe('1');
  });

  it('the day it began after Asr: Dhuhr was an ordinary prayer', () => {
    const late = trip({ startedAt: '2026-12-14', startAfter: 'asr' });
    expect(closedPrayers(after(today.asr), late)).toEqual(['fajr', 'dhuhr']);
    expect(salatDayQuery(after(today.asr), ctx(late))).not.toHaveProperty('travel');
  });

  it('one that starts later, or has ended, or cannot be read is no journey', () => {
    expect(salatDayQuery(after(today.asr), ctx(trip({ startedAt: '2026-12-15' })))).toMatchObject({
      closed: 'fajr,dhuhr',
    });
    for (const raw of [undefined, '{"active":false}', 'x', '{"active":true}', '[]', 'null']) {
      expect(parseTrip(raw)).toBeNull();
    }
  });
});

describe('what is sent', () => {
  it('the closed prayers in order, as the server reads them; left out when none', () => {
    const now = after(today.isha);
    expect(salatDayQuery(now, ctx(null)).closed).toBe('fajr,dhuhr,asr,maghrib');
    expect(salatWindow(salatToday(now), undefined, now, ctx(null)).query.closed).toBe(
      'fajr,dhuhr,asr,maghrib'
    );
    expect(salatDayQuery(before(today.sunrise), ctx(null))).not.toHaveProperty('closed');
  });

  it('waits for the settings: a journey just started on the website counts', async () => {
    const order: string[] = [];
    prefStore.setString(PREF_KEYS.musafir, '{"active":false}');
    answerSettingsFresh(async (uid) => {
      expect(uid).toBe('A');
      order.push('settings');
      prefStore.setString(PREF_KEYS.musafir, journey());
      return true;
    });
    request.mockImplementation(async (path: string) => {
      order.push(path);
      return { log: {} };
    });
    await fetchSalatLog('A', '2026-12-14', after(today.asr));
    expect(request.mock.lastCall?.[1].query).toMatchObject({ closed: 'fajr', travel: '1' });
    expect(order).toEqual(['settings', '/salat']);
    await fetchSalatAnalytics('A', 7, after(today.asr));
    expect(request.mock.lastCall?.[1].query).toMatchObject({ closed: 'fajr', travel: '1' });
  });

  it('and so does the Asr school chosen there: Dhuhr stays open until the later Asr', async () => {
    prefStore.setString(PREF_KEYS.asrMadhab, 'standard');
    const early = after(times('2026-12-14').asr);
    answerSettingsFresh(async () => {
      prefStore.setString(PREF_KEYS.asrMadhab, 'hanafi');
      return true;
    });
    expect(closedPrayers(early, null)).toEqual(['fajr', 'dhuhr']);
    request.mockResolvedValue({ log: {} });
    await fetchSalatLog('A', '2026-12-14', early);
    expect(request.mock.lastCall?.[1].query.closed).toBe('fajr');
    prefStore.remove(PREF_KEYS.asrMadhab);
  });

  it.each([
    ['refused', async () => false],
    ['failed', () => Promise.reject(new Error('offline'))],
  ])(
    'settings %s: no prayer is called over, the journey last known still counts',
    async (_w, by) => {
      prefStore.setString(PREF_KEYS.musafir, journey());
      answerSettingsFresh(by);
      request.mockResolvedValue({ log: {} });
      await fetchSalatLog('A', '2026-12-14', after(today.isha));
      expect(request.mock.lastCall?.[1].query).toEqual({
        date: '2026-12-14',
        today: '2026-12-14',
        begun: '5',
        travel: '1',
      });
    }
  );

  it('a traveller’s Friday: travel is sent, and Dhuhr waits for sunset where joining is followed', async () => {
    // 2026-12-18 is a Friday. A journey nobody ended counts on, however old.
    const friday = times('2026-12-18');
    request.mockResolvedValue({ log: {} });
    prefStore.setString(PREF_KEYS.musafir, journey({ startedAt: '2026-10-01' }));
    await fetchSalatLog('A', '2026-12-18', after(friday.asr));
    expect(request.mock.lastCall?.[1].query).toMatchObject({ closed: 'fajr', travel: '1' });
    await fetchSalatLog('A', '2026-12-18', after(friday.sunset));
    expect(request.mock.lastCall?.[1].query).toMatchObject({
      closed: 'fajr,dhuhr,asr',
      travel: '1',
    });
    // Ended on the website: from the next read on, an ordinary Friday.
    prefStore.setString(PREF_KEYS.musafir, '{"active":false}');
    await fetchSalatLog('A', '2026-12-18', after(friday.asr));
    expect(request.mock.lastCall?.[1].query).toMatchObject({ closed: 'fajr,dhuhr' });
    expect(request.mock.lastCall?.[1].query).not.toHaveProperty('travel');
  });

  it('another account’s journey is never used', () => {
    prefStore.setString(PREF_KEYS.musafir, journey());
    expect(savedTrip('A')).toMatchObject({ startedAt: '2026-12-13' });
    expect(savedTrip('B')).toBeNull();
  });
});

describe('which day of the journey a date is', () => {
  // Set out on 13 December; the times are the evening's of that prayer date.
  const starts = () => times('2026-12-13');
  const night = new Date('2026-12-14T01:00:00+06:00');
  it.each<
    [string, string | undefined, string, 'night' | 'noon' | 'no place' | 'past', number | null]
  >([
    ['the day before', undefined, '2026-12-12', 'past', null],
    ['the whole day', undefined, '2026-12-13', 'noon', 1],
    ['after Asr, at noon', 'asr', '2026-12-13', 'noon', null],
    ['after Asr, past midnight', 'asr', '2026-12-13', 'night', 1],
    ['after Asr, without a place', 'asr', '2026-12-13', 'no place', 1],
    ['after Asr, seen later as a past day', 'asr', '2026-12-13', 'past', 1],
    ['after Isha, past midnight', 'isha', '2026-12-13', 'night', null],
    ['after Isha, the next date', 'isha', '2026-12-14', 'noon', 2],
    ['across the new year', undefined, '2027-01-01', 'past', 20],
  ])('%s', (_name, startAfter, date, when, day) => {
    const at = when === 'night' ? night : new Date(`${date}T12:30:00+06:00`);
    const now = when === 'past' ? undefined : { at, starts: when === 'no place' ? {} : starts() };
    expect(journeyDayOn(trip(startAfter ? { startAfter } : {}), date, now)).toBe(day);
  });
});
