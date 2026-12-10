import {
  counterDay,
  loadZoneLookup,
  setDayStartModeLocal,
  type DayStartMode,
} from '@bustandeen/core';

import { clearPlace, savePlace } from '@/features/place/store';
import {
  prayersDue,
  salatDayQuery,
  salatOpenDay,
  salatToday,
} from '@/features/salat/logic/salatDay';
import { emptySalatLog, firstDayOpen, isPastDay } from '@/features/salat/logic/status';
import { dayClock, planStatus, prayerTiming } from '@/features/salat/logic/tracker';
import { prayerOp } from '@/features/salat/logic/writes';
import type { PrayerId } from '@/features/salat/types';

// P4-03: every salat read and write is dated by the prayer date, in every day setting (CLAUDE.md rules 4 and 5;
// TIME-02, TIME-03). The rule is core's `prayerDate` / `openPrayerDate` (web v5.194.4, PR 436); nothing new here.
// The phone's zone is Asia/Dhaka for the whole run (jest.globalSetup.js; Node fixes the zone at start, so it
// cannot change per case). With a saved place core reads the place's own zone, so the London cases are London's
// clock. Without a place the phone's clock is used, so those cases are Dhaka's. Times are core's answers,
// recorded 2026-12-11 with core 0.11.0 (web 368103db) and each country's prayer defaults:
//   Dhaka 2026-12-21:  Fajr 05:15, Dhuhr 11:57, Asr 15:40, Maghrib 17:19, Isha 18:37 (UTC+6)
//   London 2026-12-20/21: Isha 17:31, Fajr 06:22 (GMT)
//   London 2026-06-21/22: Isha 22:42, Fajr 02:43 (BST); the June night is short and Isha late.

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };

/** Runs `fn` with `place` saved (or none: the phone's clock, Asia/Dhaka here), then clears it. */
function withPlace(place: typeof DHAKA | null, fn: () => void): void {
  if (place) savePlace(place);
  else clearPlace();
  try {
    fn();
  } finally {
    clearPlace();
  }
}

/** An instant given by its UTC wall clock. */
const utc = (iso: string) => new Date(`${iso}Z`);
/** Dhaka's clock (UTC+6) on a December 2026 day; a negative hour is the evening before. */
const dhaka = (day: number, h: number, m = 0) => new Date(Date.UTC(2026, 11, day, h - 6, m));

/** What a tap on a prayer of today's prayer date writes, as the Salat tab builds it. */
function tapToday(prayer: PrayerId, now: Date, place: typeof DHAKA | null) {
  const date = salatToday(now);
  const plan = planStatus(
    {
      signedIn: true,
      date,
      isToday: true,
      log: emptySalatLog(date),
      clock: dayClock(date, now, place),
      now,
    },
    prayer,
    'completed'
  );
  if (plan.kind !== 'write') throw new Error(`no write: ${plan.kind}`);
  return prayerOp('user-a', plan.vars, now);
}

beforeAll(() => loadZoneLookup());
beforeEach(() => setDayStartModeLocal('fajr'));
afterAll(() => clearPlace());

describe('1. Isha marked after midnight belongs to the evening before', () => {
  it('Dhaka, 00:30 and 01:00: the write and today are the 20th', () => {
    withPlace(DHAKA, () => {
      for (const now of [dhaka(21, 0, 30), dhaka(21, 1)]) {
        const op = tapToday('isha', now, DHAKA);
        expect(op.body.date).toBe('2026-12-20');
        expect(op.trackingDay).toBe('2026-12-20');
        expect(op.body.prayedAt).toBe(now.toISOString());
        expect(salatDayQuery(now)).toEqual({ today: '2026-12-20', begun: '5' });
      }
    });
  });

  // Core compares instants with Fajr, so these hold on any phone; case 2 is where London's own clock matters.
  it('London, 00:30 and 01:00 in winter: the write and today are the 20th', () => {
    withPlace(LONDON, () => {
      for (const now of [utc('2026-12-21T00:30:00'), utc('2026-12-21T01:00:00')]) {
        expect(tapToday('isha', now, LONDON).body.date).toBe('2026-12-20');
        expect(salatDayQuery(now)).toEqual({ today: '2026-12-20', begun: '5' });
      }
    });
  });

  it('London, 00:30 and 01:00 BST in June (Isha at 22:42): still the 21st', () => {
    withPlace(LONDON, () => {
      for (const now of [utc('2026-06-21T23:30:00'), utc('2026-06-22T00:00:00')]) {
        expect(tapToday('isha', now, LONDON).body.date).toBe('2026-06-21');
        expect(salatToday(now)).toBe('2026-06-21');
      }
    });
  });
  it('no saved place, Dhaka phone at 00:30: the phone date, with yesterday still open', () => {
    withPlace(null, () => {
      const now = dhaka(21, 0, 30);
      expect(tapToday('isha', now, null).body.date).toBe('2026-12-21');
      expect(salatDayQuery(now)).toEqual({
        today: '2026-12-21',
        openDay: '2026-12-20',
        begun: 'none',
      });
    });
  });
});

describe('2. A minute before and after Fajr', () => {
  it('Dhaka, 05:14: still the 20th, its Isha open and the 20th not swept', () => {
    withPlace(DHAKA, () => {
      const now = dhaka(21, 5, 14);
      const date = salatToday(now);
      expect(date).toBe('2026-12-20');
      expect(prayerTiming('isha', dayClock(date, now, DHAKA), now)).toBe('current');
      expect(salatOpenDay(now)).toBe('2026-12-20');
      expect(isPastDay('2026-12-20', salatOpenDay(now), undefined)).toBe(false);
    });
  });

  it('Dhaka, 05:16: the 21st, and the 20th may now be swept', () => {
    withPlace(DHAKA, () => {
      const now = dhaka(21, 5, 16);
      expect(salatToday(now)).toBe('2026-12-21');
      expect(salatOpenDay(now)).toBe('2026-12-21');
      expect(isPastDay('2026-12-20', salatOpenDay(now), undefined)).toBe(true);
      expect(salatDayQuery(now)).toEqual({ today: '2026-12-21', begun: '1' });
    });
  });

  it('Dhaka: the 21st stays open until the next Fajr (05:16 on the 22nd)', () => {
    withPlace(DHAKA, () => {
      expect(salatOpenDay(dhaka(22, 5, 15))).toBe('2026-12-21');
      expect(isPastDay('2026-12-21', salatOpenDay(dhaka(22, 5, 15)), undefined)).toBe(false);
      expect(salatOpenDay(dhaka(22, 5, 17))).toBe('2026-12-22');
    });
  });

  it('London, 06:21 and 06:23 GMT around a 06:22 Fajr', () => {
    withPlace(LONDON, () => {
      expect(salatToday(utc('2026-12-21T06:21:00'))).toBe('2026-12-20');
      expect(salatOpenDay(utc('2026-12-21T06:21:00'))).toBe('2026-12-20');
      expect(salatToday(utc('2026-12-21T06:23:00'))).toBe('2026-12-21');
      expect(salatOpenDay(utc('2026-12-21T06:23:00'))).toBe('2026-12-21');
    });
  });

  it('London, 02:42 and 02:44 BST around a 02:43 Fajr in June', () => {
    withPlace(LONDON, () => {
      expect(salatToday(utc('2026-06-22T01:42:00'))).toBe('2026-06-21');
      expect(salatToday(utc('2026-06-22T01:44:00'))).toBe('2026-06-22');
    });
  });
});

describe('3. No saved place: the phone date, and yesterday open until noon', () => {
  it('Dhaka phone, 10:00 and 13:00', () => {
    withPlace(null, () => {
      expect(salatDayQuery(dhaka(21, 10))).toEqual({
        today: '2026-12-21',
        openDay: '2026-12-20',
        begun: 'none',
      });
      expect(salatOpenDay(dhaka(21, 11, 59))).toBe('2026-12-20');
      expect(salatOpenDay(dhaka(21, 12))).toBe('2026-12-21');
      expect(salatDayQuery(dhaka(21, 13))).toEqual({ today: '2026-12-21', begun: 'none' });
    });
  });
});

describe('4. The Hijri (maghrib) day keeps the prayer date and sends prayerDates=1', () => {
  it('Dhaka, after Maghrib and after midnight, in each day setting', () => {
    withPlace(DHAKA, () => {
      const evening = dhaka(21, 18);
      const night = dhaka(22, 0, 30);
      setDayStartModeLocal('maghrib');
      expect(salatDayQuery(evening)).toEqual({ today: '2026-12-21', begun: '4', prayerDates: '1' });
      expect(salatDayQuery(night)).toEqual({ today: '2026-12-21', begun: '5', prayerDates: '1' });
      for (const mode of ['fajr', 'midnight'] as const) {
        setDayStartModeLocal(mode);
        expect(salatDayQuery(evening)).toEqual({ today: '2026-12-21', begun: '4' });
        expect(salatDayQuery(night)).toEqual({ today: '2026-12-21', begun: '5' });
      }
    });
  });
});

describe('5. The counter-day setting never moves the salat date (rule 5)', () => {
  const modes: DayStartMode[] = ['fajr', 'midnight', 'maghrib'];

  it('Dhaka, 00:30: counters follow the setting, the prayer date does not', () => {
    withPlace(DHAKA, () => {
      const now = dhaka(22, 0, 30);
      const answers = modes.map((mode) => {
        setDayStartModeLocal(mode);
        return { mode, salat: salatToday(now), write: tapToday('isha', now, DHAKA).body.date };
      });
      expect(answers).toEqual(
        modes.map((mode) => ({ mode, salat: '2026-12-21', write: '2026-12-21' }))
      );
      expect(counterDay('fajr', now)).toBe('2026-12-21');
      expect(counterDay('midnight', now)).toBe('2026-12-22');
      expect(counterDay('maghrib', now)).toBe('2026-12-22');
    });
  });

  it('London, 00:30 BST in June', () => {
    withPlace(LONDON, () => {
      const now = utc('2026-06-21T23:30:00');
      for (const mode of modes) {
        setDayStartModeLocal(mode);
        expect(salatToday(now)).toBe('2026-06-21');
      }
      expect(counterDay('midnight', now)).toBe('2026-06-22');
    });
  });
});

describe("6. A new person's first day", () => {
  it('Dhaka: begun counts the prayers already begun, 1 to 5 (with a place never 0: before Fajr it is the evening before)', () => {
    withPlace(DHAKA, () => {
      const begun = [
        [dhaka(21, 5, 16), 1],
        [dhaka(21, 12), 2],
        [dhaka(21, 16), 3],
        [dhaka(21, 18), 4],
        [dhaka(21, 19), 5],
      ] as const;
      for (const [now, n] of begun) expect(prayersDue(now)).toBe(n);
      // Before Fajr the prayer date is the evening before, whose five have all begun.
      expect(prayersDue(dhaka(21, 5, 14))).toBe(5);
    });
  });

  it('without a place begun is none', () => {
    withPlace(null, () => {
      expect(prayersDue(dhaka(21, 16))).toBeNull();
      expect(salatDayQuery(dhaka(21, 16)).begun).toBe('none');
    });
  });

  it('the prayers the server did not count stay open on that date only', () => {
    const debt = {
      firstDay: { date: '2026-12-21', notCounted: ['fajr', 'dhuhr', 'asr'] as PrayerId[] },
    };
    expect(firstDayOpen(debt, '2026-12-21', 'asr')).toBe(true);
    expect(firstDayOpen(debt, '2026-12-21', 'maghrib')).toBe(false);
    expect(firstDayOpen(debt, '2026-12-22', 'fajr')).toBe(false);
  });
});

describe('7. A write queued at 23:50 and sent two days later', () => {
  it('keeps its date and moment; the sweep days are worked out when it is sent', () => {
    withPlace(DHAKA, () => {
      const tapped = dhaka(21, 23, 50);
      const op = tapToday('isha', tapped, DHAKA);
      const queued = JSON.stringify(op.body);
      const sent = new Date(tapped.getTime() + 2 * 86_400_000);
      // Everything in the op was fixed at the tap: the date, the moment and Isha's window that evening.
      expect(JSON.parse(queued)).toMatchObject({
        prayer: 'isha',
        status: 'completed',
        date: '2026-12-21',
        prayedAt: tapped.toISOString(),
        windowStart: dhaka(21, 18, 37).toISOString(),
      });
      expect(op.body).not.toHaveProperty('today');
      // The reads after it ask for the day of the send.
      expect(salatDayQuery(sent)).toEqual({ today: '2026-12-23', begun: '5' });
    });
  });
});
