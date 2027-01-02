import { calcPrayerTimesForDay, prayerDate } from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';

import {
  dayClock,
  finalEndOf,
  isJumuah,
  offsetDate,
  planLocation,
  planMissedReason,
  planStatus,
  prayerTiming,
  type TapContext,
} from '@/features/salat/logic/tracker';
import { emptySalatLog } from '@/features/salat/logic/status';
import type { PrayerEntry, PrayerId, SalatLog } from '@/features/salat/types';

// P4-06: the Salat tab's taps, ported from the website's salatHandlers.test.ts (v5.203.1): the guest block, the
// WEB-04 block and "marking a prayer" without the joined / travel cases (Musafir is not ported yet). TZ is
// Asia/Dhaka (jest setup); the place is Dhaka.

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka' };
const DAY = '2026-12-10';

function log(prayers: Partial<Record<PrayerId, PrayerEntry>> = {}): SalatLog {
  const l = emptySalatLog(DAY);
  return { ...l, prayers: { ...l.prayers, ...prayers } };
}

function ctx(over: Partial<TapContext> = {}): TapContext {
  return {
    signedIn: true,
    date: DAY,
    isToday: false,
    log: log(),
    clock: null,
    now: new Date(`${DAY}T15:00:00`),
    ...over,
  };
}

describe('a guest never writes: every tap opens the sign-in sheet instead', () => {
  const guest = ctx({ signedIn: false });
  it.each([
    ['Done', () => planStatus(guest, 'fajr', 'completed')],
    ['Kaza', () => planStatus(guest, 'fajr', 'kaza')],
    ['Miss', () => planStatus(guest, 'fajr', 'missed')],
    ['missed reason', () => planMissedReason(guest, 'fajr', 'busy')],
    ['where it was prayed', () => planLocation(guest, 'fajr', 'mosque')],
  ])('%s', (_name, tap) => {
    expect(tap()).toEqual({ kind: 'guest' });
  });
});

describe('a Miss the app counted by itself (WEB-04)', () => {
  it("a tap on Miss confirms it as the person's own instead of clearing it", () => {
    const p = planStatus(
      ctx({ log: log({ fajr: { status: 'missed', auto: true } }) }),
      'fajr',
      'missed'
    );
    expect(p).toMatchObject({ kind: 'write', vars: { prayer: 'fajr', status: 'missed' } });
  });

  it('a Miss the person marked is still cleared by a second tap', () => {
    const p = planStatus(ctx({ log: log({ fajr: { status: 'missed' } }) }), 'fajr', 'missed');
    expect(p).toMatchObject({ kind: 'write', vars: { prayer: 'fajr', status: 'pending' } });
  });

  it('one tap on Kaza changes it', () => {
    const p = planStatus(
      ctx({ log: log({ fajr: { status: 'missed', auto: true } }) }),
      'fajr',
      'kaza'
    );
    expect(p).toMatchObject({ kind: 'write', vars: { prayer: 'fajr', status: 'kaza' } });
  });
});

describe('marking a prayer', () => {
  const morning = new Date(`${DAY}T09:00:00`);
  const clock = dayClock(DAY, morning, DHAKA);

  it('cannot be logged before its time today (unless it was joined early)', () => {
    expect(planStatus(ctx({ isToday: true, clock, now: morning }), 'asr', 'completed')).toEqual({
      kind: 'tooEarly',
    });
    const joined = ctx({
      isToday: true,
      clock,
      now: morning,
      log: log({ asr: { status: 'completed', jam: 'taqdim' } }),
    });
    expect(planStatus(joined, 'asr', 'kaza').kind).toBe('write');
  });

  it('a past day has no such block', () => {
    expect(planStatus(ctx({ clock, now: morning }), 'isha', 'completed').kind).toBe('write');
  });

  it('tapping the same status again clears it and closes the row', () => {
    const p = planStatus(
      ctx({ log: log({ fajr: { status: 'completed', tasbeeh: true } }) }),
      'fajr',
      'completed'
    );
    expect(p).toEqual({
      kind: 'write',
      vars: { prayer: 'fajr', status: 'pending', date: DAY },
      expand: null,
      allDone: false,
    });
  });

  it('Done sends where it was prayed (home by default) and the window of the selected day', () => {
    const p = planStatus(ctx({ clock }), 'asr', 'completed');
    expect(p).toMatchObject({
      kind: 'write',
      expand: 'asr',
      vars: {
        prayer: 'asr',
        status: 'completed',
        date: DAY,
        location: 'home',
        tasbeeh: false,
        ayatulKursi: false,
        windowStart: clock?.starts.asr.toISOString(),
        windowEnd: clock?.ends.asr.toISOString(),
      },
    });
  });

  it('Kaza keeps the place already chosen', () => {
    const p = planStatus(
      ctx({ log: log({ fajr: { status: 'completed', location: 'mosque' } }) }),
      'fajr',
      'kaza'
    );
    expect(p).toMatchObject({ vars: { status: 'kaza', location: 'mosque' } });
  });

  it('Miss keeps the reason and opens the reason picker', () => {
    const p = planStatus(
      ctx({ log: log({ fajr: { status: 'pending', missedReason: 'sleep' } }) }),
      'fajr',
      'missed'
    );
    expect(p).toEqual({
      kind: 'write',
      vars: { prayer: 'fajr', status: 'missed', date: DAY, missedReason: 'sleep' },
      expand: 'fajr',
      allDone: false,
    });
  });

  it('the fifth Done or Kaza completes the day', () => {
    const four = log({
      fajr: { status: 'completed' },
      dhuhr: { status: 'kaza' },
      asr: { status: 'prayed' as never },
      maghrib: { status: 'completed' },
    });
    expect(planStatus(ctx({ log: four }), 'isha', 'completed')).toMatchObject({ allDone: true });
    expect(planStatus(ctx({ log: four }), 'isha', 'missed')).toMatchObject({ allDone: false });
  });

  it('the same missed reason again clears it', () => {
    const l = log({ fajr: { status: 'missed', missedReason: 'busy' } });
    expect(planMissedReason(ctx({ log: l }), 'fajr', 'busy')).toEqual({
      kind: 'write',
      vars: { prayer: 'fajr', status: 'missed', date: DAY, missedReason: undefined },
    });
    expect(planMissedReason(ctx({ log: l }), 'fajr', 'sleep')).toMatchObject({
      vars: { missedReason: 'sleep' },
    });
  });

  it('choosing where on an unmarked prayer marks it Done; on Kaza it stays Kaza', () => {
    expect(planLocation(ctx(), 'fajr', 'mosque')).toMatchObject({
      vars: { status: 'completed', location: 'mosque' },
    });
    expect(
      planLocation(ctx({ log: log({ fajr: { status: 'kaza' } }) }), 'fajr', 'jamat')
    ).toMatchObject({ vars: { status: 'kaza', location: 'jamat' } });
  });
});

describe('the prayer clock', () => {
  beforeAll(() => savePlace(DHAKA));
  afterAll(() => clearPlace());

  it('the 1 AM Isha: the prayer date is the evening before and Isha is the open prayer', () => {
    const oneAm = new Date('2026-12-11T01:00:00');
    const date = prayerDate(oneAm);
    expect(date).toBe(DAY);
    const clock = dayClock(date, oneAm, DHAKA);
    expect(clock?.current).toBe('isha');
    expect(prayerTiming('isha', clock, oneAm)).toBe('current');
    expect(prayerTiming('fajr', clock, oneAm)).toBe('overdue');
    // Isha's final end is the next Fajr, after 1 AM.
    expect(clock && clock.ishaFinal > oneAm).toBe(true);
  });

  it('in the afternoon: Fajr is overdue, Asr is now or later, Isha is not yet', () => {
    const now = new Date(`${DAY}T13:00:00`);
    const clock = dayClock(DAY, now, DHAKA);
    expect(prayerTiming('fajr', clock, now)).toBe('overdue');
    expect(prayerTiming('dhuhr', clock, now)).toBe('current');
    expect(prayerTiming('isha', clock, now)).toBe('future');
  });

  it('Asr is late only after sunset, not from the disliked last minutes before it', () => {
    const at = (min: number) => {
      const sunset = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, DAY).sunset;
      const now = new Date(sunset.getTime() + min * 60_000);
      return prayerTiming('asr', dayClock(DAY, now, DHAKA), now);
    };
    expect(at(-30)).toBe('current');
    // Still its time, and the prayer of now, until sunset (core 0.19.0; owner, 2027-01-02).
    expect(at(-10)).toBe('current');
    expect(at(-1)).toBe('current');
    expect(at(1)).toBe('overdue');
  });

  it('Asr and Isha have a later end: sunset and the next Fajr, the others none', () => {
    const clock = dayClock(DAY, new Date(`${DAY}T13:00:00`), DHAKA)!;
    expect(finalEndOf('asr', clock)).toEqual(clock.sunset);
    expect(finalEndOf('isha', clock)).toEqual(clock.ishaFinal);
    for (const id of ['fajr', 'dhuhr', 'maghrib'] as const)
      expect(finalEndOf(id, clock)).toBeUndefined();
    // Far north in summer Isha can begin after the middle of the night: Fajr is its only end.
    expect(
      finalEndOf('isha', { ...clock, ends: { ...clock.ends, isha: clock.ishaFinal } })
    ).toBeUndefined();
  });

  it('without a place there is no clock and no timing', () => {
    expect(dayClock(DAY, new Date(), null)).toBeNull();
    expect(prayerTiming('fajr', null, new Date())).toBeUndefined();
  });
});

describe('days and Friday', () => {
  it('moves by whole days across a month', () => {
    expect(offsetDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(offsetDate('2026-03-01', -1)).toBe('2026-02-28');
  });

  it("Friday's Dhuhr is Jumu'ah, except for a sister", () => {
    expect(isJumuah('2026-12-11', 'dhuhr', false)).toBe(true);
    expect(isJumuah('2026-12-11', 'dhuhr', true)).toBe(false);
    expect(isJumuah('2026-12-11', 'asr', false)).toBe(false);
    expect(isJumuah('2026-12-10', 'dhuhr', false)).toBe(false);
  });

  it("a Friday Dhuhr logged shortened (qasr, Musafir on the website) is Dhuhr, not Jumu'ah", () => {
    expect(isJumuah('2026-12-11', 'dhuhr', false, { qasr: true })).toBe(false);
    expect(isJumuah('2026-12-11', 'dhuhr', false, { qasr: false })).toBe(true);
    // Marked automatically while travelling: at home, or with no place chosen.
    const auto = { status: 'completed' as const, auto: true };
    expect(isJumuah('2026-12-18', 'dhuhr', false, { ...auto, location: 'home' })).toBe(false);
    expect(isJumuah('2026-12-18', 'dhuhr', false, auto)).toBe(false);
    expect(isJumuah('2026-12-18', 'dhuhr', false, { ...auto, location: 'mosque' })).toBe(true);
    expect(isJumuah('2026-12-18', 'dhuhr', false, { status: 'missed', auto: true })).toBe(true);
    expect(isJumuah('2026-12-18', 'dhuhr', false, { status: 'completed', location: 'home' })).toBe(
      true
    );
    expect(isJumuah('2026-12-18', 'dhuhr', true, { ...auto, location: 'mosque' })).toBe(false);
  });
});
