import { loadZoneLookup } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import { zikrToday } from '@/features/zikr/logic/day';
import { noonTs } from '@/features/zikr/data/sync';
import { syncClock } from '@/features/zikr/sync';

// P5-01: a zikr batch carries the offset its day was counted in: core's `getUserTimezoneOffset` (the saved
// place's clock, else the phone's), as the website sends and as salat does. Jest's phone is in Dhaka (UTC+6).

jest.mock('@/db/runner', () => ({ openSqlRunner: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));

const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
/** 2026-12-21 02:00 on Dhaka's clock = 2026-12-20 20:00 in London. */
const now = new Date(Date.UTC(2026, 11, 20, 20));

beforeAll(() => loadZoneLookup());
afterEach(() => clearPlace());

it("no saved place: the phone's offset and the phone's counter day", () => {
  const c = syncClock(now);
  expect(c.timezoneOffset).toBe(360);
  expect(c.today).toBe(zikrToday(now));
  expect(c.now).toBe(now.getTime());
});

it("a place in the phone's zone: the same offset", () => {
  savePlace(DHAKA);
  expect(syncClock(now).timezoneOffset).toBe(360);
});

it("a place in another zone: the place's offset, with the day counted on the place's clock", () => {
  savePlace(LONDON);
  const c = syncClock(now);
  expect(c.timezoneOffset).toBe(0);
  expect(c.today).toBe(zikrToday(now));
  expect(c.today).toBe('2026-12-20'); // still the 20th in London at 20:00
});

// P5-07 parity: the batch's day stamp is noon on the place's clock, as the web's `placeNoonTs`. The server reads the
// day from this time and the place's offset, so noon on the phone's clock filed it a day off once the phone and
// the place were more than 12 hours apart.
const LOS_ANGELES = { latitude: 34.0522, longitude: -118.2437, name: 'Los Angeles, United States' };

it("the day stamp is noon at the saved place, not on the phone's clock", () => {
  savePlace(LOS_ANGELES); // UTC-8 in December; the phone is in Dhaka (UTC+6), 14 hours ahead
  expect(noonTs('2026-12-20')).toBe(Date.UTC(2026, 11, 20, 20));
  savePlace(DHAKA);
  expect(noonTs('2026-12-20')).toBe(Date.UTC(2026, 11, 20, 6));
});

it("no saved place: noon on the phone's clock", () => {
  expect(noonTs('2026-12-20')).toBe(new Date(2026, 11, 20, 12).getTime());
});
