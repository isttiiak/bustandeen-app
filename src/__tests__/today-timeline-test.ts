import { type PrayerTimesResult } from '@bustandeen/core';
import {
  adhkarWindow,
  buildTimeline,
  canKazaFromHome,
  canMarkFromHome,
  currentPrayer,
  openAdhkar,
} from '@/features/home/logic/todayTimeline';

// P4-15: the website's utils/todayTimeline.test.ts (origin/main 3256bfc7), ported unchanged.
// Dhaka-like times on 2026-10-09 (TZ pinned to Asia/Dhaka for the run).
const at = (hhmm: string) => new Date(`2026-10-09T${hhmm}:00+06:00`);
const TIMES: PrayerTimesResult = {
  fajr: at('04:38'),
  sehri: at('04:38'),
  sunrise: at('05:52'),
  dhuhr: at('11:46'),
  asr: at('15:57'),
  maghrib: at('17:38'),
  isha: at('18:52'),
  sunset: at('17:38'),
};

describe('currentPrayer', () => {
  it('is last night’s ʿIshāʾ before Fajr', () => {
    expect(currentPrayer(TIMES, at('03:00'))).toBe('isha');
  });
  it('follows the start times through the day', () => {
    expect(currentPrayer(TIMES, at('04:38'))).toBe('fajr');
    expect(currentPrayer(TIMES, at('09:00'))).toBe('fajr');
    expect(currentPrayer(TIMES, at('12:00'))).toBe('dhuhr');
    expect(currentPrayer(TIMES, at('16:30'))).toBe('asr');
    expect(currentPrayer(TIMES, at('18:00'))).toBe('maghrib');
    expect(currentPrayer(TIMES, at('22:00'))).toBe('isha');
  });
});

describe('adhkarWindow (Fajr→sunrise, Maghrib→ʿIshāʾ)', () => {
  it('opens morning adhkār from Fajr until sunrise only', () => {
    expect(adhkarWindow(TIMES, at('04:37'))).toBeNull();
    expect(adhkarWindow(TIMES, at('04:38'))).toBe('morning');
    expect(adhkarWindow(TIMES, at('05:51'))).toBe('morning');
    expect(adhkarWindow(TIMES, at('05:52'))).toBeNull();
  });
  it('opens evening adhkār from Maghrib (not ʿAṣr) until ʿIshāʾ only', () => {
    expect(adhkarWindow(TIMES, at('16:30'))).toBeNull();
    expect(adhkarWindow(TIMES, at('17:37'))).toBeNull();
    expect(adhkarWindow(TIMES, at('17:38'))).toBe('evening');
    expect(adhkarWindow(TIMES, at('18:51'))).toBe('evening');
    expect(adhkarWindow(TIMES, at('18:52'))).toBeNull();
    expect(adhkarWindow(TIMES, at('23:00'))).toBeNull();
  });
});

describe('openAdhkar', () => {
  it('puts the morning card on Fajr and the evening card on Maghrib', () => {
    expect(openAdhkar(TIMES, at('05:00'))).toEqual({
      prayer: 'fajr',
      period: 'morning',
      until: TIMES.sunrise,
    });
    expect(openAdhkar(TIMES, at('18:00'))).toEqual({
      prayer: 'maghrib',
      period: 'evening',
      until: TIMES.isha,
    });
    expect(openAdhkar(TIMES, at('12:00'))).toBeNull();
  });
});

describe('buildTimeline', () => {
  it('lists the five prayers with statuses and the current one', () => {
    const rows = buildTimeline(TIMES, at('16:00'), {
      fajr: 'completed',
      dhuhr: 'kaza',
      asr: undefined,
      maghrib: 'weird',
    });
    expect(rows.map((r) => r.id)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
    expect(rows.map((r) => r.status)).toEqual([
      'completed',
      'kaza',
      'pending',
      'pending',
      'pending',
    ]);
    expect(rows.filter((r) => r.current).map((r) => r.id)).toEqual(['asr']);
    // ʿAṣr no longer opens the evening adhkār.
    expect(rows.some((r) => r.adhkar)).toBe(false);
  });
  it('attaches an adhkār card only while its window is open', () => {
    const morning = buildTimeline(TIMES, at('05:00'), {});
    expect(morning.filter((r) => r.adhkar).map((r) => r.id)).toEqual(['fajr']);
    expect(morning[0].adhkar).toEqual({ period: 'morning', until: TIMES.sunrise });
    const evening = buildTimeline(TIMES, at('18:00'), {});
    expect(evening.filter((r) => r.adhkar).map((r) => r.id)).toEqual(['maghrib']);
    expect(evening[3].adhkar).toEqual({ period: 'evening', until: TIMES.isha });
    expect(buildTimeline(TIMES, at('20:00'), {}).some((r) => r.adhkar)).toBe(false);
  });
});

describe('canMarkFromHome', () => {
  const base = {
    status: 'pending' as const,
    times: TIMES,
    now: at('16:00'),
    excused: false,
    travelling: false,
  };
  it('allows a pending current prayer in fajr mode, even before Fajr', () => {
    expect(canMarkFromHome(base)).toBe(true);
    expect(canMarkFromHome({ ...base, now: at('02:00') })).toBe(true);
  });
  it('never re-marks Done/Kaza; a Miss can be corrected to Done', () => {
    expect(canMarkFromHome({ ...base, status: 'completed' })).toBe(false);
    expect(canMarkFromHome({ ...base, status: 'kaza' })).toBe(false);
    expect(canMarkFromHome({ ...base, status: 'missed' })).toBe(true);
  });
  it('defers to the Salat page in Rayhanah days and Musafir mode', () => {
    expect(canMarkFromHome({ ...base, excused: true })).toBe(false);
    expect(canMarkFromHome({ ...base, travelling: true })).toBe(false);
  });
  it('every day setting: the row is the prayer date, so ʿIshāʾ at 22:00 and at 02:00 too', () => {
    expect(canMarkFromHome({ ...base, now: at('02:00') })).toBe(true);
    expect(canMarkFromHome({ ...base, now: at('22:00') })).toBe(true);
  });
});

describe('canKazaFromHome', () => {
  const base = {
    prayer: 'dhuhr' as const,
    status: 'pending' as const,
    times: TIMES,
    now: at('16:00'),
    excused: false,
    travelling: false,
  };
  it('offers Kaza once the prayer’s own time is over, not before', () => {
    expect(canKazaFromHome({ ...base, now: at('15:56') })).toBe(false); // Ẓuhr still on
    expect(canKazaFromHome({ ...base, now: at('15:57') })).toBe(true); // ʿAṣr began
    expect(canKazaFromHome({ ...base, prayer: 'fajr', now: at('05:51') })).toBe(false);
    expect(canKazaFromHome({ ...base, prayer: 'fajr', now: at('05:52') })).toBe(true);
    expect(canKazaFromHome({ ...base, prayer: 'maghrib', now: at('18:51') })).toBe(false);
    expect(canKazaFromHome({ ...base, prayer: 'maghrib', now: at('18:52') })).toBe(true);
  });
  it('ʿAṣr: on time until sunset, the makrūh margin is not Kaza', () => {
    expect(canKazaFromHome({ ...base, prayer: 'asr', now: at('17:25') })).toBe(false);
    expect(canKazaFromHome({ ...base, prayer: 'asr', now: at('17:37') })).toBe(false);
    expect(canKazaFromHome({ ...base, prayer: 'asr', now: at('17:38') })).toBe(true);
  });
  it('never for ʿIshāʾ, at any hour', () => {
    for (const hhmm of ['22:00', '23:59', '02:00', '04:37']) {
      expect(canKazaFromHome({ ...base, prayer: 'isha', now: at(hhmm) })).toBe(false);
    }
  });
  it('only for pending or Miss (Miss → Kaza is allowed)', () => {
    expect(canKazaFromHome({ ...base, status: 'missed' })).toBe(true);
    expect(canKazaFromHome({ ...base, status: 'completed' })).toBe(false);
    expect(canKazaFromHome({ ...base, status: 'kaza' })).toBe(false);
  });
  it('not in Rayhanah days or Musafir mode', () => {
    expect(canKazaFromHome({ ...base, excused: true })).toBe(false);
    expect(canKazaFromHome({ ...base, travelling: true })).toBe(false);
  });
  it('after midnight, before Fajr: the Fajr to Maghrib of the prayer date are over', () => {
    const oneAm = new Date(at('01:00').getTime() + 86_400_000);
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib'] as const) {
      expect(canKazaFromHome({ ...base, prayer, now: oneAm })).toBe(true);
    }
  });
});

// App cases on core's own times for the saved place (P4-15): the timeline is built from the prayer date's
// times, so before Fajr it is still last evening's day. Dhaka 2026-12-21: Fajr 05:15, Isha 18:37 (UTC+6).
describe('on the prayer date (core times, Dhaka saved)', () => {
  const { loadZoneLookup } =
    jest.requireActual<typeof import('@bustandeen/core')>('@bustandeen/core');
  const { clearPlace, savePlace } =
    jest.requireActual<typeof import('@/features/place/store')>('@/features/place/store');
  const { prayerDateTimes, salatToday } = jest.requireActual<
    typeof import('@/features/salat/logic/salatDay')
  >('@/features/salat/logic/salatDay');
  const dhaka = (day: number, h: number, m = 0) => new Date(Date.UTC(2026, 11, day, h - 6, m));

  beforeAll(async () => {
    await loadZoneLookup();
    savePlace({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka' });
  });
  afterAll(() => clearPlace());

  it('1 AM: Isha of the evening before is the current row; Fajr to Maghrib can take Kaza, Isha never', () => {
    const now = dhaka(21, 1);
    expect(salatToday(now)).toBe('2026-12-20');
    const times = prayerDateTimes(now)!;
    const rows = buildTimeline(times, now, {});
    expect(rows.filter((r) => r.current).map((r) => r.id)).toEqual(['isha']);
    const rules = { status: 'pending' as const, times, now, excused: false, travelling: false };
    expect(canMarkFromHome(rules)).toBe(true);
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib'] as const) {
      expect(canKazaFromHome({ ...rules, prayer })).toBe(true);
    }
    expect(canKazaFromHome({ ...rules, prayer: 'isha' })).toBe(false);
  });

  it('a minute before Fajr it is still last night; a minute after, a new day with Fajr current', () => {
    const before = dhaka(21, 5, 14);
    const after = dhaka(21, 5, 16);
    expect(currentPrayer(prayerDateTimes(before)!, before)).toBe('isha');
    const rows = buildTimeline(prayerDateTimes(after)!, after, {});
    expect(rows.filter((r) => r.current).map((r) => r.id)).toEqual(['fajr']);
    // A new day: nothing of it is over yet, so no Kaza anywhere.
    const times = prayerDateTimes(after)!;
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
      expect(
        canKazaFromHome({
          prayer,
          status: 'pending',
          times,
          now: after,
          excused: false,
          travelling: false,
        })
      ).toBe(false);
    }
  });

  it('Rayhanah days: neither Done nor Kaza from Home', () => {
    const now = dhaka(21, 16);
    const times = prayerDateTimes(now)!;
    const rules = { status: 'pending' as const, times, now, excused: true, travelling: false };
    expect(canMarkFromHome(rules)).toBe(false);
    expect(canKazaFromHome({ ...rules, prayer: 'dhuhr' })).toBe(false);
  });
});
