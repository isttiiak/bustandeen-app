import {
  calcPrayerTimesForDay,
  loadZoneLookup,
  setDayStartModeLocal,
  type DayStartMode,
} from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import {
  EMPTY_NAFL,
  naflChoices,
  planNaflToggle,
  planNaflType,
  planTypeRakat,
  totalRakat,
  typeRakat,
} from '@/features/salat/logic/nafl';
import { tahajjudNight } from '@/features/salat/logic/tahajjud';
import type { NaflEntry } from '@/features/salat/types';
import { prefStore } from '@/lib/prefs';

// P4-10. Ports of the web's `components/salat/tahajjudNight.test.ts` (v5.203.1; time audit g): from Isha to Fajr
// the card is tonight's (the coming date), beside the still-open Isha; at any other time it is the night of the
// date on screen. Then the nafl handlers of the web's `useSalatNaflDebt.ts`.

const MODES: DayStartMode[] = ['fajr', 'midnight', 'maghrib'];
const place = (latitude: number, longitude: number) =>
  savePlace({ latitude, longitude, name: 'x' });

beforeEach(async () => {
  await loadZoneLookup();
  place(23.81, 90.41); // Dhaka
});
afterEach(() => prefStore.remove('bustandeen_calc_method'));
afterAll(() => clearPlace());

describe.each(MODES)('%s mode, Dhaka', (mode) => {
  beforeEach(() => setDayStartModeLocal(mode));

  it.each([
    ['Thu 19:30, after Isha', '2026-12-03T19:30:00+06:00'],
    ['Thu 23:30', '2026-12-03T23:30:00+06:00'],
    ['Fri 00:30', '2026-12-04T00:30:00+06:00'],
    ['Fri 03:30', '2026-12-04T03:30:00+06:00'],
  ])('%s is the night of Friday', (_l, iso) => {
    expect(tahajjudNight('2026-12-03', true, new Date(iso))).toEqual({
      night: '2026-12-04',
      tonight: true,
    });
  });

  it('opens at Isha and closes at Fajr, to the minute', () => {
    const thu = calcPrayerTimesForDay(23.81, 90.41, '2026-12-03');
    const fri = calcPrayerTimesForDay(23.81, 90.41, '2026-12-04');
    const tonight = (ms: number) => tahajjudNight('2026-12-03', true, new Date(ms)).tonight;
    expect(tonight(thu.isha.getTime() - 60_000)).toBe(false);
    expect(tonight(thu.isha.getTime() + 60_000)).toBe(true);
    expect(tonight(fri.fajr.getTime() - 60_000)).toBe(true);
    expect(tonight(fri.fajr.getTime() + 60_000)).toBe(false);
  });

  it('in the day it is the night of the date on screen, so it can be marked late', () => {
    expect(tahajjudNight('2026-12-04', true, new Date('2026-12-04T10:00:00+06:00'))).toEqual({
      night: '2026-12-04',
      tonight: false,
    });
  });

  it('a past date shows its own night, also at night', () => {
    expect(tahajjudNight('2026-12-01', false, new Date('2026-12-04T03:30:00+06:00'))).toEqual({
      night: '2026-12-01',
      tonight: false,
    });
  });
});

describe('elsewhere', () => {
  beforeEach(() => setDayStartModeLocal('fajr'));

  it('Isha after civil midnight (Glasgow in May): still Maghrib at 00:05', () => {
    place(55.86, -4.25);
    prefStore.setString('bustandeen_calc_method', 'MuslimWorldLeague');
    expect(tahajjudNight('2026-05-03', true, new Date('2026-05-04T00:05:00+01:00')).tonight).toBe(
      false
    );
    expect(tahajjudNight('2026-05-03', true, new Date('2026-05-04T00:30:00+01:00'))).toEqual({
      night: '2026-05-04',
      tonight: true,
    });
  });

  it.each([
    ['2026-03-08', '2026-03-08T03:30:00-04:00'],
    ['2026-11-01', '2026-11-01T03:30:00-05:00'],
  ])('New York on a DST change: %s', (night, iso) => {
    place(40.71, -74);
    expect(tahajjudNight('2026-01-01', true, new Date(iso))).toEqual({ night, tonight: true });
  });

  it('no Isha or Fajr (polar summer): the date on screen', () => {
    place(69.65, 18.96);
    expect(tahajjudNight('2026-06-21', true, new Date('2026-06-21T23:00:00Z')).tonight).toBe(false);
  });

  it('no saved place: the date on screen', () => {
    clearPlace();
    expect(tahajjudNight('2026-12-04', true, new Date('2026-12-04T03:30:00+06:00'))).toEqual({
      night: '2026-12-04',
      tonight: false,
    });
  });
});

describe('nafl (web useSalatNaflDebt)', () => {
  const done = (types: NaflEntry['types']): NaflEntry => ({ completed: true, types, rakat: 2 });

  it('the picker: never Witr, Tahajjud only from an older mark, Tarawih only in Ramadan', () => {
    const ids = (chosen: NaflEntry['types'], ramadan: boolean) =>
      naflChoices(chosen, ramadan).map((m) => m.id);
    expect(ids([], false)).toEqual([
      'ishraq',
      'duha',
      'awwabin',
      'tahiyyat_wudu',
      'tahiyyat_masjid',
      'hajat',
      'istikharah',
    ]);
    expect(ids([], true)).toContain('tarawih');
    expect(ids(['tahajjud', 'witr'], false)).toContain('tahajjud');
    expect(ids(['tahajjud', 'witr'], false)).not.toContain('witr');
  });

  it('default rakat: 2, Awwabin 6, Tarawih 8; an override wins', () => {
    expect(typeRakat('duha', {})).toBe(2);
    expect(typeRakat('awwabin', {})).toBe(6);
    expect(typeRakat('tarawih', {})).toBe(8);
    expect(typeRakat('duha', { duha: 4 })).toBe(4);
    expect(totalRakat(['duha', 'awwabin'], { duha: 4 })).toBe(10);
  });

  it('Mark done keeps the kinds and opens; un-marking clears the kinds and the overrides and closes', () => {
    expect(planNaflToggle(EMPTY_NAFL, {})).toEqual({
      vars: { completed: true, types: [], rakat: 2 },
      overrides: {},
      expand: true,
    });
    expect(planNaflToggle({ completed: false, types: ['duha'], rakat: 4 }, { duha: 4 })).toEqual({
      vars: { completed: true, types: ['duha'], rakat: 4 },
      overrides: { duha: 4 },
      expand: true,
    });
    expect(planNaflToggle(done(['duha']), { duha: 4 })).toEqual({
      vars: { completed: false, types: [], rakat: 2 },
      overrides: {},
      expand: false,
    });
  });

  it('a tile adds or removes its kind; the sum never goes under 2; removing forgets its override', () => {
    expect(planNaflType(done([]), 'awwabin', {}).vars).toEqual({
      completed: true,
      types: ['awwabin'],
      rakat: 6,
    });
    const off = planNaflType(done(['duha', 'ishraq']), 'duha', { duha: 6 });
    expect(off).toEqual({ vars: { completed: true, types: ['ishraq'], rakat: 2 }, overrides: {} });
    expect(planNaflType(done(['duha']), 'duha', {}).vars.rakat).toBe(2);
  });

  it('− and + move two rakat at a time and stop at 2', () => {
    const up = planTypeRakat(done(['duha', 'ishraq']), 'duha', 1, {});
    expect(up).toEqual({
      vars: { completed: true, types: ['duha', 'ishraq'], rakat: 6 },
      overrides: { duha: 4 },
    });
    expect(planTypeRakat(done(['duha']), 'duha', -1, {}).vars.rakat).toBe(2);
  });
});
