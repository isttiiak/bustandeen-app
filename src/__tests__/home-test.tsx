import * as Haptics from 'expo-haptics';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useEffect as mockUseEffect } from 'react';
import { AppState } from 'react-native';

import { islamicDay } from '@/lib/days';
import { digits } from '@/lib/format';
import { i18n } from '@/lib/i18n';
import {
  calcPrayerTimesForDay,
  formatTime,
  getNight,
  loadZoneLookup,
  placeYmd,
  setCalcMethod,
} from '@bustandeen/core';

import {
  buildHomeDay,
  currentStart,
  fastingMark,
  formatCountdown,
  nextRowId,
  type HomeDay,
} from '@/features/home/schedule';
import { clearPlace, savePlace } from '@/features/place/store';
import recorded from './fixtures/core-prayer-times.recorded.json';
import { heroInfo } from '@/features/home/heroInfo';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { setProto } from '@/features/home/proto';
import { setOnHome } from '@/features/home/sections';
import { verseOfDay, VERSES } from '@/features/home/verses';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { createOwnActions, ownActions } from '@/features/moments/ownActions';
import { setCacheOwner } from '@/lib/query';
import { uiPrefs } from '@/lib/uiPrefs';
import { ToastProvider } from '@/ui/Overlays';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/lib/days', () => ({
  ...jest.requireActual('@/lib/days'),
  islamicDay: jest.fn(jest.requireActual('@/lib/days').islamicDay),
}));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate, push: mockPush }),
  useLocalSearchParams: () => ({}),
  // Runs the focus callback once on mount, like a screen that gains focus when it first shows.
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));

// The Home zikr card reads the zikr store (local database). Tests set its numbers directly.
const mockZikr = {
  todayTotal: 0,
  streak: 0,
  day: '2026-12-21',
  goal: { dailyTarget: 100, graceDays: 1 },
};
jest.mock('@/features/zikr/store', () => ({
  useZikr: () => mockZikr,
  zikrStore: () => ({ refreshDay: () => false }),
}));

// Home's salat day (P4-15): the Salat tab's hooks and writes. Tests set the day's statuses and read the writes.
const mockLog: { prayers: Record<string, { status: string }> } = { prayers: {} };
const mockMark = jest.fn((_vars: unknown) => Promise.resolve());
let mockSignedIn = true;
jest.mock('@/features/salat/hooks/useSalatWrites', () => ({
  useSalatDayLog: (date: string) => ({ data: { _id: '', date, ...mockLog } }),
  useSalatWrites: () => ({ owner: 'user-a', ops: [], dropped: 0 }),
}));
// The account's Quran numbers (P6-18); a guest has none.
let mockQuran: { todayAyat: number; streak: number; goalMet?: boolean } | undefined;
jest.mock('@/features/quran/hooks/useQuranSummary', () => ({
  useQuranSummary: () => ({ data: mockQuran }),
}));
jest.mock('@/features/salat/store', () => ({
  salatWrites: () => ({ markPrayer: mockMark }),
}));
const mockExcuse = { wholeDay: false, running: false, prayers: [] as string[] };
let mockDiscreet = false;
jest.mock('@/features/rayhanah/hooks/useRayhanahExcuse', () => ({
  useRayhanahExcuse: () => mockExcuse,
  useDiscreet: () => mockDiscreet,
}));
jest.mock('@/features/auth/store', () => ({
  useAuth: () => ({ status: mockSignedIn ? 'signed_in' : 'signed_out' }),
}));

// Today's fast (P7-08) is tested on its own in `home-fasting-test.tsx`; here only what the hero does with it.
const mockFast = { fasting: true };
jest.mock('@/features/fasting/hooks/useTodayFast', () => ({
  useTodayFast: () => ({ ...mockFast }),
  useCardFast: () => ({ ...mockFast }),
}));
jest.mock('@/features/fasting/components/FastingHomeCard', () => ({
  FastingHomeCard: () => null,
}));

// Home's day comes from core at the saved place (P3-01). The clock is pinned: Dhaka's zone, and a fixed
// instant on 2026-12-21, a day core recorded (core-prayer-times.recorded.json). In Dhaka that day:
// Fajr 05:15, sunrise 06:36, Dhuhr 11:57, Asr 15:40, Maghrib 17:19, Isha 18:37.
const realTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Asia/Dhaka';
});
afterAll(() => {
  process.env.TZ = realTz;
});
const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
/** An instant on 2026-12-21 at Dhaka's clock (UTC+6). */
const dhakaAt = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 21, h - 6, m));
const at = (h: number, m = 0, s = 0) => new Date(2026, 10, 19, h, m, s);

const KEYS = ['fajr', 'sehri', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha', 'sunset'] as const;
const ms = (t: HomeDay['times']) => KEYS.map((k) => t[k].getTime());
type Row = [
  number,
  string | null,
  string | null,
  number | null,
  boolean | null,
  string | null,
  string,
  number,
];
const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };

describe("Home's day against core's recorded answers (fiqh-adjacent, rule 4)", () => {
  beforeEach(async () => {
    savePlace(DHAKA);
    await loadZoneLookup();
  });
  afterEach(() => clearPlace());

  it("Dhaka 2026-12-21: the day's times are core's, default method and school", () => {
    const day = buildHomeDay(DHAKA.latitude, DHAKA.longitude, dhakaAt(13));
    expect(ms(day.times)).toEqual(recorded['times|dhaka|2026-12-21'].calcPrayerTimes);
    expect(ms(day.timelineTimes)).toEqual(recorded['times|dhaka|2026-12-21'].default);
    expect(ms(day.fastTimes)).toEqual(recorded['times|dhaka|2026-12-21'].default);
    expect(day.placeClockZone).toBeNull(); // the phone is on Dhaka's clock
  });

  it('every recorded moment of that Dhaka day: the same current, forbidden, nafl and next prayer', () => {
    const rows = recorded['widget|dhaka|2026-12-21'].rows as unknown as Row[];
    let checked = 0;
    let moved = 0;
    for (const [atMs, forbidden, current, currentEnd, ishaBest, nafl, next, nextTime] of rows) {
      const now = new Date(atMs);
      // The record keeps 2026-12-21's times for 48 hours; Home uses the place's day of `now`.
      if (placeYmd(DHAKA.latitude, DHAKA.longitude, now) !== '2026-12-21') continue;
      const day = buildHomeDay(DHAKA.latitude, DHAKA.longitude, now);
      const w = day.widget;
      // The record is core 0.8.0 without a place: the night's ends were today's ʿIshāʾ - 24 h and Fajr + 24 h.
      // Home now passes the place (core 0.9.0), so ʿIshāʾ's ends and tomorrow's Fajr are the real night's
      // (`getNight`), as on the Prayer Times page; the change is at most a minute.
      const night = getNight(day.times, DHAKA, now);
      // Core 0.20.0 (owner, 2027-01-02) counts the night from sunset, no longer from ʿIshāʾ, for its middle and its last
      // third: the record's two sums are done again here from the sunset and Fajr. Everything else must match it.
      const length = night.end.getTime() - night.sunset.getTime();
      const middle = night.sunset.getTime() + length / 2;
      const lastThird = night.sunset.getTime() + (length * 2) / 3;
      const best = current === 'isha' ? atMs < middle : ishaBest;
      const open = current === 'isha' ? (atMs >= lastThird ? 'tahajjud' : null) : nafl;
      if (best !== ishaBest || open !== nafl) moved++;
      const end = current === 'isha' ? (best ? middle : night.end.getTime()) : currentEnd;
      const nt =
        next === 'fajr' && atMs >= day.times.fajr.getTime() ? night.end.getTime() : nextTime;
      if (current !== 'isha' || best === ishaBest) {
        // The middle itself is about 40 minutes earlier than the recorded one.
        const most = best && current === 'isha' ? 45 * 60_000 : 60_000;
        expect(Math.abs((end ?? 0) - (currentEnd ?? 0))).toBeLessThanOrEqual(most);
      }
      expect(Math.abs(nt - nextTime)).toBeLessThanOrEqual(60_000);
      expect([
        w.forbiddenWindow?.label ?? null,
        w.currentMandatory,
        w.currentMandatoryEnd?.getTime() ?? null,
        w.ishaBest,
        w.naflWindow?.id ?? null,
        w.nextMandatory,
        w.nextMandatoryTime.getTime(),
      ]).toEqual([forbidden, current, end, best, open, next, nt]);
      checked++;
    }
    expect(checked).toBe(72); // a whole day, every 20 minutes
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(4); // only around the middle and the last third
  });

  it('Dhaka, 2 January 2027: the middle of the night is 23:22 and Tahajjud opens at 01:21 (core 0.20.0)', () => {
    const evening = new Date(Date.UTC(2027, 0, 2, 14)); // 20:00
    const day = buildHomeDay(DHAKA.latitude, DHAKA.longitude, evening);
    expect(formatTime(day.widget.isha!.middle!)).toMatch(/^11:22\sPM$/);
    const late = new Date(Date.UTC(2027, 0, 2, 20)); // 02:00 on the 3rd
    const nafl = buildHomeDay(DHAKA.latitude, DHAKA.longitude, late).widget.naflWindow;
    expect(nafl?.id).toBe('tahajjud');
    expect(formatTime(nafl!.start)).toMatch(/^0?1:21\sAM$/);
  });

  it("after midnight the five are still last evening's (prayer date), and suhoor is the coming fast's", () => {
    const night = new Date(Date.UTC(2026, 11, 21, 19, 30)); // 01:30 on 22 Dec in Dhaka
    const day = buildHomeDay(DHAKA.latitude, DHAKA.longitude, night);
    expect(ms(day.timelineTimes)).toEqual(recorded['times|dhaka|2026-12-21'].default);
    expect(day.prayers.find((p) => p.id === 'isha')!.minutes).toBeLessThan(day.nowMinutes);
    expect(day.nowMinutes).toBeGreaterThan(24 * 60);
    const mark = fastingMark(day, night);
    expect(mark?.kind).toBe('suhoor');
    expect(placeYmd(DHAKA.latitude, DHAKA.longitude, mark!.at)).toBe('2026-12-22');
  });

  it('the times sheet marks the next prayer by its time: none after ʿIshāʾ begins or after midnight', () => {
    const at = (h: number, m = 0) =>
      nextRowId(buildHomeDay(DHAKA.latitude, DHAKA.longitude, dhakaAt(h, m)));
    expect(at(16)).toBe('maghrib');
    expect(at(5, 30)).toBe('dhuhr'); // in Fajr: the list is today's
    expect(at(5, 0)).toBeNull(); // before Fajr 05:15 the list is still last evening's: its Fajr has passed
    expect(at(20)).toBeNull(); // next is tomorrow's Fajr, not in the list
    expect(at(25, 30)).toBeNull(); // 01:30: the list is last evening's; its Fajr has passed
  });

  it("shows times as the website does (core's formatTime)", () => {
    const instants = ['2026-01-15T00:00:00Z', '2026-03-08T06:59:00Z', '2026-06-21T13:45:30Z'];
    expect(instants.map((i) => formatTime(new Date(i)))).toEqual(
      recorded.formatTime['en|dhaka'].slice(0, 3)
    );
  });

  it("the arc's current window ends where core ends the prayer (Fajr at sunrise, ʿAṣr before sunset)", () => {
    const fajr = buildHomeDay(DHAKA.latitude, DHAKA.longitude, dhakaAt(5, 30));
    expect(fajr.widget.currentMandatory).toBe('fajr');
    expect(fajr.widget.currentMandatoryEnd?.getTime()).toBe(fajr.times.sunrise.getTime());
    const asr = buildHomeDay(DHAKA.latitude, DHAKA.longitude, dhakaAt(16));
    expect(asr.widget.currentMandatory).toBe('asr');
    expect(asr.widget.currentMandatoryEnd?.getTime()).toBe(asr.times.sunset.getTime() - 17 * 60000);
    expect(asr.toMinutes(asr.widget.currentMandatoryEnd!)).toBe(16 * 60 + 59); // sunset 17:16 less 17 minutes, on Dhaka's clock
  });

  it("the current prayer's start is core's own, also for ʿIshāʾ after midnight", () => {
    const night = dhakaAt(25); // 01:00 on 22 Dec
    const day = buildHomeDay(DHAKA.latitude, DHAKA.longitude, night);
    expect(day.widget.currentMandatory).toBe('isha');
    expect(currentStart(day, 'isha', night)?.getTime()).toBe(day.timelineTimes.isha.getTime());
    expect(currentStart(day, 'isha', night)?.getTime()).toBe(
      recorded['times|dhaka|2026-12-21'].default[6]
    );
  });

  it('a place in another zone: its own times, on its own clock', async () => {
    savePlace(LONDON);
    await loadZoneLookup();
    const noonLondon = new Date(Date.UTC(2026, 5, 21, 12));
    const day = buildHomeDay(LONDON.latitude, LONDON.longitude, noonLondon);
    expect(day.placeClockZone).toBe('Europe/London');
    // With London saved, core's default is the UK's (Moonsighting Committee, standard ʿAṣr); the record's
    // `default` column was taken with no place, on a Dhaka-zoned machine.
    expect(ms(day.times)).toEqual(recorded['times|london|2026-06-21'].MoonsightingCommittee);
    // Minutes are on London's clock: Dhuhr just after 13:00 BST, not Dhaka's evening.
    const dhuhr = day.prayers.find((p) => p.id === 'dhuhr')!.minutes;
    expect(dhuhr).toBeGreaterThan(13 * 60);
    expect(dhuhr).toBeLessThan(13 * 60 + 10);
  });
});

describe('countdown', () => {
  it('formats HH:MM:SS and never goes below zero', () => {
    expect(formatCountdown(((8 * 60 + 54) * 60 + 25) * 1000)).toBe('08:54:25');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });
});

describe('digits', () => {
  it('converts digits to Bangla numerals only in Bangla', () => {
    expect(digits('05:02', 'bn')).toBe('০৫:০২');
    expect(digits('05:02', 'en')).toBe('05:02');
  });
});

describe('verse of the day', () => {
  it('is stable within a day and changes the next day', () => {
    expect(verseOfDay(at(1)).key).toBe(verseOfDay(at(23)).key);
    expect(verseOfDay(new Date(2026, 10, 20)).key).not.toBe(verseOfDay(at(12)).key);
    expect(VERSES.every((v) => v.arabic && v.en && v.bn && /^\d+:\d+$/.test(v.key))).toBe(true);
  });
});

describe('Home screen', () => {
  beforeEach(() => {
    mockLog.prayers = {};
    mockMark.mockClear();
    mockNavigate.mockClear();
    mockSignedIn = true;
  });
  beforeEach(async () => {
    setLang('en');
    savePlace(DHAKA);
    await loadZoneLookup();
    jest.useFakeTimers({
      now: dhakaAt(13),
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    });
    setProto({
      layout: 'a',
      frame: 'arch',
      simMinutes: null,
    });
    mockFast.fasting = true;
    setOnHome('today', true);
    setOnHome('verse', true);
  });
  afterEach(() => {
    jest.useRealTimers();
    clearPlace();
  });

  const atClock = async (h: number, m = 0) => {
    jest.setSystemTime(dhakaAt(h, m));
  };

  const renderHome = async () =>
    render(
      <ToastProvider>
        <HomeScreen />
      </ToastProvider>
    );

  it('layout A: current prayer with start and end, next prayer, iftar, verse and the five cards', async () => {
    await renderHome();
    expect(screen.getByTestId('hero')).toBeOnTheScreen();
    expect(screen.getByText('Current salat')).toBeOnTheScreen();
    // Dhaka's Dhuhr to Asr on 2026-12-21, as core recorded them, on the website's clock format.
    expect(screen.getByText('11:57 AM - 03:40 PM')).toBeOnTheScreen();
    expect(screen.getByText('Next · Asr')).toBeOnTheScreen();
    expect(screen.queryByText('Dhaka (sample)')).toBeNull();
    expect(screen.getByRole('button', { name: 'Dhaka' })).toBeOnTheScreen();
    expect(screen.getByText('Iftar')).toBeOnTheScreen();
    expect(screen.getByText('Verse of the day')).toBeOnTheScreen();
    for (const name of ['Prayer times', 'Tracker', 'Zikr', 'Quran']) {
      expect(screen.getByRole('button', { name: `Open ${name}` })).toBeOnTheScreen();
    }
  });

  it("today's prayers and the verse are left out until they are switched on", async () => {
    prefStore.remove(PREF_KEYS.appHome);
    await renderHome();
    expect(screen.queryByTestId('today-timeline')).toBeNull();
    expect(screen.queryByText('Verse of the day')).toBeNull();
    await act(async () => setOnHome('verse', true));
    expect(screen.getByText('Verse of the day')).toBeOnTheScreen();
  });

  it('puts forbidden time in the place of the current prayer', async () => {
    await atClock(6, 40); // sunrise 06:36, forbidden until 06:56
    await renderHome();
    expect(screen.getByText('Forbidden time')).toBeOnTheScreen();
    expect(screen.queryByText('Current salat')).toBeNull();
  });

  it('shows suhoor before Fajr and no fasting line when not fasting', async () => {
    await atClock(4, 30);
    await renderHome();
    expect(screen.getByText('Suhoor ends')).toBeOnTheScreen();
    expect(screen.getByText('05:12 AM')).toBeOnTheScreen(); // core's sehri: Fajr less Bangladesh's 3 minutes
    await screen.unmount();
    mockFast.fasting = false;
    await renderHome();
    expect(screen.queryByText('Suhoor ends')).toBeNull();
  });

  it('zikr card: today, else the streak, else the word (real zikr data)', async () => {
    Object.assign(mockZikr, { todayTotal: 54, streak: 9 });
    const { unmount } = await renderHome();
    expect(screen.getByText('54')).toBeOnTheScreen();
    expect(screen.queryByText('9')).toBeNull();
    await unmount();

    Object.assign(mockZikr, { todayTotal: 0, streak: 9 });
    const second = await renderHome();
    expect(screen.getByText('9')).toBeOnTheScreen();
    await second.unmount();

    Object.assign(mockZikr, { todayTotal: 0, streak: 0 });
    await renderHome();
    expect(screen.getAllByText('Zikr').length).toBeGreaterThan(1); // card title + the word
  });

  it('quran card: today, else the streak, else the word; it opens the Quran tab', async () => {
    mockQuran = { todayAyat: 37, streak: 8 };
    const first = await renderHome();
    expect(screen.getByText('37')).toBeOnTheScreen();
    expect(screen.queryByText('8')).toBeNull();
    await first.unmount();

    mockQuran = { todayAyat: 0, streak: 8 };
    const second = await renderHome();
    expect(screen.getByText('8')).toBeOnTheScreen();
    await second.unmount();

    mockQuran = undefined;
    await renderHome();
    expect(screen.getAllByText('Quran')).toHaveLength(2); // card title + the word
    await fireEvent.press(screen.getByRole('button', { name: 'Open Quran' }));
    expect(mockNavigate).toHaveBeenCalledWith('/quran');
  });

  it('opens the zikr counter from the card', async () => {
    await renderHome();
    fireEvent.press(screen.getByRole('button', { name: 'Open Zikr' }));
    expect(mockPush).toHaveBeenCalledWith('/zikr');
  });

  it('the arch shows the real day and opens the Salat tab; nothing is sample data', async () => {
    mockLog.prayers = { fajr: { status: 'completed' }, dhuhr: { status: 'kaza' } };
    setProto({ layout: 'b' });
    await renderHome();
    expect(screen.getByRole('button', { name: 'Fajr, Done' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Dhuhr, Done' })).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: 'Salat today: 2/5' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Asr' }));
    expect(mockNavigate).toHaveBeenCalledWith('/salat');
    expect(mockMark).not.toHaveBeenCalled();
  });

  it('layout A and the plain frame show the same marks', async () => {
    mockLog.prayers = { asr: { status: 'completed' } };
    setProto({ frame: 'plain' });
    await renderHome();
    expect(screen.getByTestId('hero')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Asr, Done' })).toBeOnTheScreen();
  });

  it('layout B can also show the website-style prayer row, in either frame', async () => {
    setProto({ layout: 'b', prayerRow: false });
    await renderHome();
    expect(screen.getAllByRole('button', { name: 'Asr' })).toHaveLength(1);
    await act(async () => setProto({ prayerRow: true }));
    expect(screen.getAllByRole('button', { name: 'Asr' })).toHaveLength(2);
    await act(async () => setProto({ prayerRow: false, frame: 'arch' }));
  });

  it('timeline: Mark Done on the current prayer writes it on the prayer date', async () => {
    await renderHome(); // 13:00, Dhuhr is current
    expect(screen.getByTestId('today-timeline')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
    expect(mockMark).toHaveBeenCalledWith(
      expect.objectContaining({ prayer: 'dhuhr', status: 'completed', date: '2026-12-21' })
    );
  });

  it('only the prayer that is on now is shown, and the next one takes its place', async () => {
    const shown = () =>
      ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].filter((id) =>
        screen.queryByTestId(`timeline-${id}`)
      );
    await renderHome();
    expect(shown()).toEqual(['dhuhr']);
    await atClock(16);
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(shown()).toEqual(['asr']);
  });

  it('timeline: one-tap Kaza once its own time is over (Fajr after sunrise)', async () => {
    await atClock(9);
    await renderHome();
    expect(screen.queryByText('Now')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Mark Fajr as Kaza' }));
    expect(mockMark).toHaveBeenCalledWith(
      expect.objectContaining({ prayer: 'fajr', status: 'kaza', date: '2026-12-21' })
    );
  });

  it.each([
    ['Dhuhr', 13, 'dhuhr'],
    ['Isha', 23, 'isha'],
  ])('timeline: no Kaza while %s can still be prayed', async (_, hour, id) => {
    await atClock(hour);
    await renderHome();
    expect(screen.getByTestId(`timeline-done-${id}`)).toBeOnTheScreen();
    expect(screen.getByText('Now')).toBeOnTheScreen();
    expect(screen.queryByTestId(`timeline-kaza-${id}`)).toBeNull();
  });

  it('timeline on the day her period starts: only an excused prayer reads Excused', async () => {
    mockExcuse.prayers = ['asr', 'maghrib', 'isha'];
    try {
      await renderHome(); // Dhuhr is on
      expect(screen.queryByText('Excused')).toBeNull();
      expect(screen.getByTestId('timeline-done-dhuhr')).toBeOnTheScreen();
      await atClock(16);
      await act(async () => jest.advanceTimersByTime(60_000));
      expect(within(screen.getByTestId('timeline-asr')).getByText('Excused')).toBeTruthy();
      expect(screen.queryByTestId('timeline-done-asr')).toBeNull();
    } finally {
      mockExcuse.prayers = [];
    }
  });
  it.each([
    ['fajr', 9],
    ['dhuhr', 13],
    ['asr', 16],
    ['isha', 20],
  ])('discreet mode: her excused %s reads Done, and nothing is written', async (id, hour) => {
    mockExcuse.prayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    mockDiscreet = true;
    try {
      await atClock(hour);
      await renderHome();
      expect(screen.queryByText('Excused')).toBeNull();
      expect(within(screen.getByTestId(`timeline-${id}`)).getByText('Done')).toBeTruthy();
      expect(screen.queryByTestId(`timeline-done-${id}`)).toBeNull();
      expect(screen.queryByTestId(`timeline-kaza-${id}`)).toBeNull();
      expect(mockMark).not.toHaveBeenCalled();
    } finally {
      mockExcuse.prayers = [];
      mockDiscreet = false;
    }
  });
  it('timeline: a Done prayer offers nothing more and its card is one line; its tag says Done', async () => {
    mockLog.prayers = { dhuhr: { status: 'completed' } };
    await renderHome();
    expect(within(screen.getByTestId('timeline-dhuhr')).getByText('Done')).toBeTruthy();
    expect(screen.queryByTestId('timeline-done-dhuhr')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open the Salat page' })).toBeNull();
    expect(screen.queryByTestId('timeline-closing')).toBeNull();
    // The Tracker card still leads there.
    await fireEvent.press(screen.getByRole('button', { name: 'Open Tracker' }));
    expect(mockNavigate).toHaveBeenCalledWith('/salat');
  });

  describe('the small lights', () => {
    // Lights that start together lie side by side: React must be able to tell them apart.
    let errors: jest.SpyInstance;
    beforeEach(() => {
      errors = jest.spyOn(console, 'error');
    });
    afterEach(() => {
      const twins = errors.mock.calls.filter(([m]) => String(m).includes('same key'));
      errors.mockRestore();
      expect(twins).toEqual([]);
    });

    const LIGHTS = ['drawn-check', 'ripple', 'card-light', 'timeline-closing', 'page-turn'];
    const lights = () =>
      LIGHTS.filter((id) => screen.queryAllByTestId(id, { includeHiddenElements: true }).length);
    const tracker = () => screen.getByRole('progressbar').props.accessibilityLabel;
    /** The outbox: what is saved shows as marked. */
    const saves = () =>
      mockMark.mockImplementation((vars) => {
        const { prayer, status } = vars as { prayer: string; status: string };
        mockLog.prayers = { ...mockLog.prayers, [prayer]: { status } };
        return Promise.resolve();
      });
    const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
    const four = () =>
      Object.fromEntries(
        ['fajr', 'asr', 'maghrib', 'isha'].map((p) => [p, { status: 'completed' }])
      );
    const quranRead = (todayAyat: number, goalMet: boolean) =>
      (mockQuran = { todayAyat, streak: 3, goalMet });
    const DAY = '2026-12-21';
    beforeEach(() => {
      saves();
      setProto({ layout: 'b' });
      prefStore.remove(PREF_KEYS.goalLight);
      jest.mocked(Haptics.notificationAsync).mockClear();
    });
    afterEach(async () => {
      await screen.unmount();
      mockMark.mockReset().mockImplementation(() => Promise.resolve());
      mockQuran = undefined;
      Object.assign(mockZikr, { todayTotal: 0 });
      mockDiscreet = false;
      mockExcuse.running = false;
      mockExcuse.prayers = [];
      uiPrefs.setReduceMotion('auto');
      setCacheOwner(null);
    });

    it('a page that is only opened stays still, whatever is done already', async () => {
      mockLog.prayers = { ...four(), dhuhr: { status: 'completed' } };
      mockZikr.todayTotal = 500;
      quranRead(12, true);
      await renderHome();
      expect(tracker()).toBe('Salat today: 5/5');
      expect(screen.getAllByTestId('goal-check')).toHaveLength(2);
      expect(lights()).toEqual([]);
    });

    it('Done: the check, the ring and the closing card, once; then the page is still again', async () => {
      await renderHome();
      await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
      expect(lights()).toEqual(['drawn-check', 'ripple', 'timeline-closing']);
      expect(tracker()).toBe('Salat today: 1/5');
      expect(screen.getByText('0/5', { includeHiddenElements: true })).toBeTruthy(); // the old number, leaving
      await pass(1600);
      expect(lights()).not.toContain('ripple');
      expect(screen.queryByTestId('timeline-closing', { includeHiddenElements: true })).toBeNull();
      expect(screen.queryByText('0/5', { includeHiddenElements: true })).toBeNull();
      expect(screen.queryByText('All five salat done', { exact: false })).toBeNull();
    });

    it('nothing moves before the mark is saved, and nothing at all when it could not be', async () => {
      let fail: (e: Error) => void = () => undefined;
      mockMark.mockImplementation(() => new Promise((_, reject) => (fail = reject)));
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      mockLog.prayers = four();
      await renderHome();
      await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
      expect(mockMark).toHaveBeenCalledTimes(1);
      expect(lights()).toEqual([]);
      await act(async () => fail(new Error('full')));
      await pass(4000);
      expect(lights()).toEqual([]);
      expect(Haptics.notificationAsync).not.toHaveBeenCalledWith('success');
    });

    it('a mark from the server or another phone moves nothing', async () => {
      await renderHome();
      mockLog.prayers = { dhuhr: { status: 'completed' } };
      await pass(60_000); // the page reads the day again with the next minute
      expect(tracker()).toBe('Salat today: 1/5');
      expect(lights()).toEqual([]);
      expect(screen.queryByText('0/5', { includeHiddenElements: true })).toBeNull();
    });

    it('all five: the light along the arch and round the Tracker card, then the words, once', async () => {
      mockLog.prayers = four();
      await renderHome();
      await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
      expect(lights()).toContain('card-light');
      // One ring for the tap on the timeline, one on the arch, and one for each of the five points.
      expect(screen.getAllByTestId('ripple', { includeHiddenElements: true })).toHaveLength(7);
      expect(Haptics.notificationAsync).not.toHaveBeenCalled();
      await pass(1800);
      expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
      await pass(3000);
      expect(screen.queryByTestId('card-light', { includeHiddenElements: true })).toBeNull();
      expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    });

    it('Kaza is quiet, also as the fifth: a check, no ring and no light', async () => {
      const { fajr: _, ...rest } = four();
      mockLog.prayers = { ...rest, dhuhr: { status: 'completed' } };
      await atClock(9); // Fajr's time is over, Dhuhr's has not begun
      await renderHome();
      await fireEvent.press(screen.getByTestId('timeline-kaza-fajr'));
      expect(tracker()).toBe('Salat today: 5/5');
      expect(lights()).toEqual(['drawn-check']);
    });

    it('reduce animations: the mark is there and nothing moves', async () => {
      uiPrefs.setReduceMotion('on');
      mockLog.prayers = four();
      await renderHome();
      await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
      expect(tracker()).toBe('Salat today: 5/5');
      expect(lights()).toEqual([]);
      expect(screen.queryByText('4/5', { includeHiddenElements: true })).toBeNull();
      expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1); // the words come at once
    });

    it('discreet mode: a prayer drawn done by the clock moves nothing', async () => {
      mockDiscreet = true;
      mockExcuse.prayers = ['asr', 'maghrib', 'isha'];
      mockLog.prayers = { fajr: { status: 'completed' }, dhuhr: { status: 'completed' } };
      await renderHome();
      await pass(5.8 * 3600_000); // past Isha: all five read done
      expect(tracker()).toBe('Salat today: 5/5');
      expect(lights()).toEqual([]);
      expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    });

    it('a goal reached on another page: Home shows its light once that day', async () => {
      setCacheOwner('u1');
      quranRead(20, true);
      ownActions.goalReached('quran', 'u1', DAY);
      await renderHome();
      expect(lights()).toEqual(['drawn-check', 'card-light', 'page-turn']);
      expect(screen.getByRole('button', { name: 'Open Quran, Daily goal reached' })).toBeTruthy();
      await screen.unmount();
      ownActions.goalReached('quran', 'u1', DAY); // back under the goal and over it again
      await renderHome();
      expect(lights()).toEqual([]);
      expect(screen.getAllByTestId('goal-check')).toHaveLength(1); // the gold check stays
    });

    /** As the app killed by Android left it: nothing in memory, the goal of that day saved. */
    const reachedBefore = (topic: 'salat' | 'zikr' | 'quran', day = DAY) =>
      createOwnActions(prefStore).goalReached(topic, 'u1', day);

    it('the goal was reached and the app was closed: the light comes on the first Home of that day, once', async () => {
      reachedBefore('zikr');
      mockZikr.todayTotal = 100;
      await renderHome(); // the account is known a moment later
      expect(lights()).toEqual([]);
      await act(async () => setCacheOwner('u1'));
      expect(lights()).toContain('card-light');
      expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
      await screen.unmount();
      await renderHome();
      expect(lights()).toEqual([]);
    });

    const five = () => ({ ...four(), dhuhr: { status: 'completed' } });

    it('all five completed on the Salat tab: Home shows their light once, and no single check moves', async () => {
      setCacheOwner('u1');
      reachedBefore('salat'); // the app was closed in between
      mockLog.prayers = five();
      await renderHome();
      expect(lights()).toEqual(['ripple', 'card-light']);
      // One for each of the five points, and none for a tap.
      expect(screen.getAllByTestId('ripple', { includeHiddenElements: true })).toHaveLength(5);
      await pass(5000);
      expect(lights()).toEqual([]);
      expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
      await screen.unmount();
      await renderHome();
      expect(lights()).toEqual([]);
    });

    it('the light of all five waits until Home shows five, and is not for yesterday', async () => {
      setCacheOwner('u1');
      reachedBefore('salat');
      mockLog.prayers = four();
      await renderHome();
      expect(lights()).toEqual([]);
      mockLog.prayers = five();
      await pass(60_000);
      expect(lights()).toContain('card-light');
      await screen.unmount();
      prefStore.remove(PREF_KEYS.goalLight);
      reachedBefore('salat', '2026-12-20');
      await renderHome();
      expect(lights()).toEqual([]);
    });

    it('reduce animations: the light of all five is not drawn later either', async () => {
      uiPrefs.setReduceMotion('on');
      setCacheOwner('u1');
      reachedBefore('salat');
      mockLog.prayers = five();
      await renderHome();
      expect(lights()).toEqual([]);
    });

    it('the fifth marked on Home had its light there: it does not come again', async () => {
      setCacheOwner('u1');
      mockLog.prayers = four();
      await renderHome();
      await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
      expect(lights()).toContain('card-light');
      await screen.unmount();
      ownActions.goalReached('salat', 'u1', DAY);
      await renderHome();
      expect(lights()).toEqual([]);
    });

    it('a goal of yesterday has no light today', async () => {
      setCacheOwner('u1');
      reachedBefore('zikr', '2026-12-20');
      await renderHome();
      expect(lights()).toEqual([]);
    });

    it.each(['discreet mode', 'a Rayhanah day'])(
      'in %s no light comes by itself when the app is opened again',
      async (which) => {
        mockDiscreet = which === 'discreet mode';
        mockExcuse.running = !mockDiscreet;
        setCacheOwner('u1');
        reachedBefore('zikr');
        reachedBefore('salat');
        mockLog.prayers = five();
        await renderHome();
        expect(lights()).toEqual([]);
        expect(Haptics.notificationAsync).not.toHaveBeenCalled();
      }
    );

    it('a goal reached by listening with the phone locked waits until the app is in front', async () => {
      const watch = jest.mocked(AppState.addEventListener);
      watch.mockClear();
      const before = AppState.currentState;
      AppState.currentState = 'background';
      setCacheOwner('u1');
      await renderHome();
      await act(async () => ownActions.goalReached('quran', 'u1', DAY));
      expect(lights()).toEqual([]);
      AppState.currentState = 'active';
      await act(async () => watch.mock.calls.forEach(([, changed]) => changed('active')));
      expect(lights()).toContain('card-light');
      AppState.currentState = before;
    });

    it("another account's goal is not shown", async () => {
      setCacheOwner('u2');
      ownActions.goalReached('zikr', 'u1', DAY);
      await renderHome();
      expect(lights()).toEqual([]);
    });
  });

  it('timeline at 1 AM: Isha of the evening before, written on that date', async () => {
    jest.setSystemTime(new Date(Date.UTC(2026, 11, 21, 1 - 6)));
    await renderHome();
    await fireEvent.press(screen.getByTestId('timeline-done-isha'));
    expect(mockMark).toHaveBeenCalledWith(
      expect.objectContaining({ prayer: 'isha', status: 'completed', date: '2026-12-20' })
    );
  });

  it('timeline for a guest: no write, the sign-in note instead', async () => {
    mockSignedIn = false;
    await renderHome();
    await fireEvent.press(screen.getByTestId('timeline-done-dhuhr'));
    expect(mockMark).not.toHaveBeenCalled();
  });

  it('the Prayer times card opens the Prayer Times page (P3-02), not a drawer', async () => {
    await renderHome();
    await fireEvent.press(screen.getByRole('button', { name: 'Open Prayer times' }));
    expect(mockPush).toHaveBeenCalledWith('/prayer-times');
  });

  it('ʿIshāʾ: better before the middle of the night, as on the website', async () => {
    await atClock(19, 0);
    await renderHome();
    expect(screen.getByText(/^Better before 11:\d\d\sPM$/)).toBeOnTheScreen();
    expect(screen.getByText('Middle of the night in')).toBeOnTheScreen();
    expect(screen.queryByText(/Best/)).toBeNull(); // its sources do not call this part the best
  });

  it('no saved place: the website\'s "Enable Prayer Times" card, which opens the place screen', async () => {
    clearPlace();
    await renderHome();
    expect(screen.queryByTestId('hero')).toBeNull();
    expect(screen.getByText('Enable Prayer Times')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('home-set-place'));
    expect(mockPush).toHaveBeenCalledWith('/place');
  });

  it('the phone on another zone than the place: place clock label and the time-zone card', async () => {
    savePlace(LONDON);
    await loadZoneLookup();
    await renderHome();
    expect(screen.getByText('London time')).toBeOnTheScreen();
    expect(screen.getByText('Your phone is on a different time zone')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep London' }));
    expect(screen.queryByText('Your phone is on a different time zone')).toBeNull();
  });

  it('shows the time now between the pill and the prayer name, in both layouts (P3-03)', async () => {
    await atClock(16, 5);
    const now = formatTime(dhakaAt(16, 5));
    for (const layout of ['a', 'b'] as const) {
      setProto({ layout });
      const r = await renderHome();
      expect(screen.getByText(now)).toBeOnTheScreen();
      // One spoken sentence, time first, then the pill and the name: not announced on its own every minute.
      expect(
        screen.getByLabelText(new RegExp(`^Time now ${now}\\. Current salat: Asr\\.`))
      ).toBeOnTheScreen();
      await r.unmount();
    }
  });

  it("the time now is the place's clock when the phone is on another zone, and in Bangla digits", async () => {
    await atClock(16, 5); // 10:05 in London
    savePlace(LONDON);
    await loadZoneLookup();
    const first = await renderHome();
    expect(screen.getByText(formatTime(dhakaAt(16, 5)))).toBeOnTheScreen();
    expect(formatTime(dhakaAt(16, 5))).toMatch(/^0?10:05\sAM$/);
    await first.unmount();
    clearPlace();
    savePlace(DHAKA);
    await act(async () => setLang('bn'));
    await renderHome();
    expect(screen.getByText(digits(formatTime(dhakaAt(16, 5)), 'bn'))).toBeOnTheScreen();
    expect(digits(formatTime(dhakaAt(16, 5)), 'bn')).toMatch(/০৪:০৫|৪:০৫/);
    await act(async () => setLang('en'));
  });

  it('names each forbidden time: sun at its peak, sunset', async () => {
    await atClock(11, 50);
    const first = await renderHome();
    expect(screen.getByText('Sun at its peak')).toBeOnTheScreen();
    await first.unmount();
    await atClock(17, 17); // sunset 17:16, Maghrib 17:19: ʿAṣr is over
    await renderHome();
    expect(screen.queryByLabelText(/Current salat: Asr\./)).toBeNull();
  });

  it('ʿAṣr: both its ends, and the current prayer until sunset with the forbidden time beside it (Bukhari 579)', async () => {
    await atClock(16, 5);
    const first = await renderHome();
    expect(
      screen.getByText(/^Best until 0?4:59\sPM, ends at sunset 0?5:16\sPM$/)
    ).toBeOnTheScreen();
    expect(screen.getByText('Best time left')).toBeOnTheScreen();
    await first.unmount();
    await atClock(17, 5);
    await renderHome();
    expect(
      screen.getByText(/^Best time has passed, still valid until 0?5:16\sPM$/)
    ).toBeOnTheScreen();
    expect(screen.getByTestId('hero-warning')).toHaveTextContent(/Forbidden/i);
    expect(screen.getByLabelText(/Current salat: Asr\..*Forbidden/i)).toBeOnTheScreen();
  });

  it('in Bangla: ʿAṣr and ʿIshāʾ say their two ends', async () => {
    await act(async () => setLang('bn'));
    await atClock(16, 5);
    const first = await renderHome();
    expect(
      screen.getByText(/^উত্তম সময় ০?৪:৫৯\sPM পর্যন্ত, শেষ সূর্যাস্তে ০?৫:১৬\sPM$/)
    ).toBeOnTheScreen();
    await first.unmount();
    await atClock(17, 5);
    const second = await renderHome();
    expect(screen.getByTestId('hero-warning')).toHaveTextContent('নিষিদ্ধ সময় · সূর্যাস্তের সময়');
    await second.unmount();
    await atClock(19, 0);
    await renderHome();
    expect(screen.getByText(/^১১:\S+\sPM-এর আগে পড়া উত্তম$/)).toBeOnTheScreen();
    expect(screen.getByText('মধ্যরাত (রাতের অর্ধেক) হতে বাকি')).toBeOnTheScreen();
    await act(async () => setLang('en'));
  });

  it('ʿIshāʾ far north in summer, when it begins after the middle of the night: only its end', async () => {
    savePlace(LONDON);
    await loadZoneLookup();
    setCalcMethod('MuslimWorldLeague');
    try {
      // London, 20 May 2027: sunset 20:50, ʿIshāʾ after the middle of the night.
      const times = calcPrayerTimesForDay(LONDON.latitude, LONDON.longitude, '2027-05-20');
      const now = new Date(times.isha.getTime() + 60_000);
      const day = buildHomeDay(LONDON.latitude, LONDON.longitude, now);
      const info = heroInfo(day, now, i18n.t, 'en', false);
      expect(day.widget.isha).toMatchObject({ best: false, middle: null });
      expect(info.window).toBe(`Ends at ${formatTime(getNight(times, LONDON).end)}`);
      expect(info.countLabel).toBe('Ends in');
    } finally {
      prefStore.remove(PREF_KEYS.calcMethod);
    }
  });

  it('ʿIshāʾ after the middle of the night: still valid until Fajr', async () => {
    await atClock(25); // 01:00 on 22 Dec
    await renderHome();
    expect(screen.getByText(/^Better earlier, still valid until /)).toBeOnTheScreen();
    expect(screen.getByText('Next · Fajr')).toBeOnTheScreen();
  });

  it('no suhoor or iftar line unless it is a fasting day, and none after Maghrib', async () => {
    mockFast.fasting = false;
    await renderHome();
    expect(screen.queryByText('Iftar')).toBeNull();
    await screen.unmount();
    mockFast.fasting = true;
    await atClock(17, 30); // Maghrib 17:19
    await renderHome();
    expect(screen.queryByText('Iftar')).toBeNull();
    expect(screen.queryByText('Suhoor ends')).toBeNull();
  });

  it('switches to Bangla with Bangla digits', async () => {
    await renderHome();
    await act(async () => setLang('bn'));
    expect(screen.getAllByText('যুহর', { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('১১:৫৭', { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getByText('আজকের আয়াত', { exact: false })).toBeOnTheScreen();
  });
});

it('the Hijri line follows the Islamic day, as on the calendar tab', async () => {
  await act(async () => setLang('en'));
  jest.mocked(islamicDay).mockReturnValue('2026-11-30');
  await render(
    <ToastProvider>
      <HomeScreen />
    </ToastProvider>
  );
  expect(screen.getByText(/\b20\b.*1448/)).toBeTruthy();
  jest.mocked(islamicDay).mockReset();
});
