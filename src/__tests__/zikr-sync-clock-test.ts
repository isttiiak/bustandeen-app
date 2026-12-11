import { loadZoneLookup } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import { zikrToday } from '@/features/zikr/logic/day';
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
