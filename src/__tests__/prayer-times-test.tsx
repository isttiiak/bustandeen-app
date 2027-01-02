import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  calcPrayerTimes,
  calcPrayerTimesForDay,
  dayTimeline,
  formatTime,
  getAsrMadhab,
  getCalcMethod,
  getNight,
  loadZoneLookup,
  setAsrMadhab,
  setCalcMethod,
} from '@bustandeen/core';
import { Linking } from 'react-native';

import { buildHomeDay } from '@/features/home/schedule';
import { setProto } from '@/features/home/proto';
import { clearPlace, savePlace } from '@/features/place/store';
import { DefaultsSuggestion } from '@/features/prayer-times/components/DefaultsSuggestion';
import { PrayerTimeSettings } from '@/features/prayer-times/components/PrayerTimeSettings';
import { clockState, formatCountdown, nextFast } from '@/features/prayer-times/logic/clock';
import { entryKey, withFinalEnds } from '@/features/prayer-times/logic/timeline';
import { PrayerTimesScreen } from '@/features/prayer-times/screens/PrayerTimesScreen';
import { setLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { translateReference } from '@/lib/reference';
import { ToastProvider } from '@/ui/Overlays';

jest.mock('@/platform/location', () => ({ getOneFix: jest.fn() }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: () => true,
    replace: jest.fn(),
    push: mockPush,
  }),
  useLocalSearchParams: () => mockParams,
}));

// The phone is on Dhaka's clock (jest.globalSetup.js). In Dhaka on 2026-12-21 (core's recorded day): Fajr 05:15,
// sunrise 06:36, Dhuhr 11:57, Asr 15:40, Maghrib 17:19, Isha 18:37.
const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
/** An instant at Dhaka's clock (UTC+6), on 2026-12-21 unless another day is given. */
const dhakaAt = (h: number, m = 0, day = 21) => new Date(Date.UTC(2026, 11, day, h - 6, m));
const dayAt = (now: Date) => {
  const times = calcPrayerTimes(DHAKA.latitude, DHAKA.longitude, now);
  return { times, entries: dayTimeline(times, DHAKA, now) };
};

beforeEach(async () => {
  savePlace(DHAKA);
  await loadZoneLookup();
});
afterEach(() => clearPlace());

describe('the page reads every time from core (fiqh-adjacent, rule 4)', () => {
  it('before Fajr: last night is still ʿIshāʾ, which ends at today Fajr, and Tahajjud is open', async () => {
    const now = dhakaAt(4, 30);
    const { times, entries } = dayAt(now);
    const s = clockState(times, entries, DHAKA, now);
    expect(s.current).toBe('isha');
    expect(s.currentTrackable).toBe(true);
    expect(s.currentEnd?.getTime()).toBe(times.fajr.getTime());
    expect(s.nafl?.id).toBe('tahajjud');
    // The timeline shows the night that is ending: ʿIshāʾ is last evening's, with its final end today's Fajr.
    const isha = entries.find((e) => e.kind === 'prayer' && e.id === 'isha');
    expect(isha?.kind === 'prayer' && isha.finalEndTime?.getTime()).toBe(times.fajr.getTime());
    const yesterday = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, '2026-12-20');
    expect(isha?.kind === 'prayer' && isha.time.getTime()).toBe(yesterday.isha.getTime());
  });

  it('the last minutes before sunset: still ʿAṣr, which ends at sunset, with the forbidden window open', async () => {
    const now = dhakaAt(17, 5);
    const { times, entries } = dayAt(now);
    const s = clockState(times, entries, DHAKA, now);
    expect(s.current).toBe('asr');
    // ʿAṣr is on time until sunset (Sahih al-Bukhari 579; owner, 2027-01-02).
    expect(s.currentTrackable).toBe(true);
    expect(s.currentEnd?.getTime()).toBe(times.sunset.getTime());
    expect(s.asr?.best).toBe(false);
    expect(s.forbidden?.id).toBe('forbidden-sunset');
    expect(s.next).toBe('maghrib');
  });

  it('from sunset until Maghrib begins: "After" ʿAṣr, no end to count to', async () => {
    const { times, entries } = dayAt(dhakaAt(17, 5));
    const at = (d: Date) => clockState(times, entries, DHAKA, d);
    expect(at(new Date(times.sunset.getTime() - 1)).currentTrackable).toBe(true);
    const over = at(times.sunset);
    expect([over.current, over.currentTrackable, over.currentEnd, over.asr]).toEqual([
      'asr',
      false,
      null,
      null,
    ]);
  });

  it('ʿIshāʾ counts to Fajr all night, and both prayers show their later end all day', async () => {
    const now = dhakaAt(19);
    const { times, entries } = dayAt(now);
    const night = getNight(times, DHAKA, now);
    expect(clockState(times, entries, DHAKA, now).currentEnd?.getTime()).toBe(night.end.getTime());
    const finals = withFinalEnds(entries, times, DHAKA, now).flatMap((e) =>
      e.kind === 'prayer' && e.finalEndTime ? [[e.id, e.finalEndTime.getTime()]] : []
    );
    expect(finals).toEqual([
      ['asr', times.sunset.getTime()],
      ['isha', night.end.getTime()],
    ]);
  });

  it('London in summer, ʿIshāʾ after the middle of the night: Fajr is its only end', async () => {
    setCalcMethod('MuslimWorldLeague');
    try {
      const times = calcPrayerTimesForDay(LONDON.latitude, LONDON.longitude, '2027-05-20');
      const night = getNight(times, LONDON);
      expect(night.middle.getTime()).toBeLessThan(times.isha.getTime());
      const rows = withFinalEnds(
        dayTimeline(times, LONDON, times.dhuhr),
        times,
        LONDON,
        times.dhuhr
      );
      const isha = rows.find((e) => e.kind === 'prayer' && e.id === 'isha');
      expect(isha).toMatchObject({ endTime: night.end, finalEndTime: undefined });
    } finally {
      prefStore.remove(PREF_KEYS.calcMethod);
    }
  });

  it("Home and the page agree on the Tahajjud start and ʿIshāʾ's earlier end (core getNight)", async () => {
    // Dhaka, December, the night counted from sunset (core 0.20.0): before its middle (23:15) at 19:00 and 23:00; the
    // last third (Tahajjud) at 02:00 and 04:50.
    const cases: [Date, 'isha-best' | 'tahajjud'][] = [
      [dhakaAt(19), 'isha-best'],
      [dhakaAt(23), 'isha-best'],
      [dhakaAt(2, 0, 22), 'tahajjud'],
      [dhakaAt(4, 50, 22), 'tahajjud'],
    ];
    for (const [now, kind] of cases) {
      const w = buildHomeDay(DHAKA.latitude, DHAKA.longitude, now).widget;
      const { entries } = dayAt(now);
      if (kind === 'tahajjud') {
        const tahajjud = entries.find((e) => e.kind === 'nafl' && e.id === 'tahajjud');
        expect(w.naflWindow?.id).toBe('tahajjud');
        expect(w.naflWindow?.start.getTime()).toBe(
          tahajjud?.kind === 'nafl' ? tahajjud.start.getTime() : NaN
        );
      } else {
        const isha = entries.find((e) => e.kind === 'prayer' && e.id === 'isha');
        expect([w.currentMandatory, w.ishaBest]).toEqual(['isha', true]);
        expect(w.currentMandatoryEnd?.getTime()).toBe(
          isha?.kind === 'prayer' ? isha.endTime.getTime() : NaN
        );
      }
    }
  });

  it("far north before Fajr (London, June, Karachi 18°): still Maghrib, ending at last night's ʿIshāʾ", async () => {
    const before = getCalcMethod();
    setCalcMethod('Karachi');
    try {
      const now = new Date(Date.UTC(2026, 5, 20, 23, 15));
      const times = calcPrayerTimes(LONDON.latitude, LONDON.longitude, now);
      const s = clockState(times, dayTimeline(times, LONDON, now), LONDON, now);
      expect(s.current).toBe('maghrib');
      expect(s.next).toBe('isha');
      expect(s.currentEnd?.getTime()).toBe(s.nextTime.getTime());
      expect(s.nextTime.getTime()).toBe(getNight(times, LONDON, now).start.getTime());
    } finally {
      setCalcMethod(before);
    }
  });

  it("the next fast: today's until Maghrib, then tomorrow's at the place (sehri, never bare Fajr)", async () => {
    const { times } = dayAt(dhakaAt(13));
    expect(nextFast(times, DHAKA, false)).toEqual({
      tomorrow: false,
      sehri: times.sehri,
      iftar: times.maghrib,
    });
    const tomorrow = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, '2026-12-22');
    expect(nextFast(times, DHAKA, true)).toEqual({
      tomorrow: true,
      sehri: tomorrow.sehri,
      iftar: tomorrow.maghrib,
    });
    expect(times.sehri.getTime()).toBeLessThan(times.fajr.getTime()); // Bangladesh: 3 min before Fajr
  });

  it('counts down as the website does', async () => {
    expect(formatCountdown(3_909_000, 'en')).toBe('1h 05m 09s');
    expect(formatCountdown(59_000, 'en')).toBe('00m 59s');
    expect(formatCountdown(-5, 'en')).toBe('00m 00s');
    // Bangla has no English letters in it.
    expect(formatCountdown(3_909_000, 'bn')).toBe('01:05:09');
    expect(formatCountdown(-5, 'bn')).toBe('00:00:00');
  });

  it('writes citations in Bangla for Bangla readers, unchanged in English', async () => {
    expect(translateReference('Ṣaḥīḥ al-Bukhārī 1145', 'bn')).toBe('সহীহ বুখারী ১১৪৫');
    expect(translateReference('Tirmidhī 586 (ḥasan, al-Albānī; ḍaʿīf, Darussalam)', 'bn')).toBe(
      'তিরমিযী ৫৮৬ (হাসান, আলবানী; যঈফ, দারুসসালাম)'
    );
    expect(translateReference('Ṣaḥīḥ Muslim 831', 'en')).toBe('Ṣaḥīḥ Muslim 831');
  });
});

describe('Prayer Times screen', () => {
  beforeEach(() => {
    setLang('en');
    mockParams = {};
    setProto({ simMinutes: null });
    jest.useFakeTimers({
      now: dhakaAt(13),
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const renderPage = async () =>
    render(
      <ToastProvider>
        <PrayerTimesScreen />
      </ToastProvider>
    );

  /** The page the gear opens (More, Place and prayer times). */
  const openSettings = async () =>
    render(
      <ToastProvider>
        <PrayerTimeSettings />
      </ToastProvider>
    );

  it("shows core's day in order, the live clock, current Dhuhr and next ʿAṣr", async () => {
    await renderPage();
    const { entries } = dayAt(dhakaAt(13));
    const rows = screen.getAllByTestId(/^pt-(prayer|event|forbidden|nafl)-/);
    expect(rows.map((r) => r.props.testID)).toEqual(entries.map((e) => `pt-${entryKey(e)}`));
    expect(screen.getByTestId('prayer-times-clock')).toHaveTextContent('01:00:00 PM');
    // Dhuhr ends at ʿAṣr (15:40): 2 h 40 min from 13:00.
    expect(screen.getByTestId('prayer-times-countdown')).toHaveTextContent('2h 40m 00s');
    expect(screen.getByText("For today's fast")).toBeOnTheScreen();
    for (const e of entries) {
      if (e.kind === 'prayer') {
        expect(screen.getByTestId(`pt-${entryKey(e)}`)).toHaveTextContent(formatTime(e.time), {
          exact: false,
        });
      }
    }
  });

  it("in the last minutes before sunset: ʿAṣr is lit, and the card says today's can still be prayed, with its sources", async () => {
    jest.setSystemTime(dhakaAt(17, 5));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderPage();
    expect(screen.getByTestId('pt-prayer-asr')).toHaveTextContent(/Current/);
    expect(screen.getByTestId('prayer-times-ends')).toHaveTextContent(
      /^Best time has passed, still valid until 0?5:16\sPM$/
    );
    const text =
      /^If you have not prayed today's Asr, pray it now, before sunset \(Bukhārī 579\)\./;
    expect(screen.getAllByText(text)).toHaveLength(1); // on the clock
    await fireEvent.press(screen.getByRole('button', { name: /^Forbidden: At Sunset/ }));
    expect(screen.getAllByText(text)).toHaveLength(2);
    await fireEvent.press(screen.getByRole('link', { name: /Muslim 622/ }));
    expect(open).toHaveBeenCalledWith('https://sunnah.com/muslim:622');
  });

  it('the clock in ʿIshāʾ: better before the middle of the night, then valid until Fajr', async () => {
    jest.setSystemTime(dhakaAt(20));
    const first = await renderPage();
    expect(screen.getByTestId('prayer-times-ends')).toHaveTextContent(
      /^Better before 11:\d\d\sPM$/
    );
    await first.unmount();
    jest.setSystemTime(dhakaAt(1, 0, 22));
    await renderPage();
    expect(screen.getByTestId('prayer-times-ends')).toHaveTextContent(
      /^Better earlier, still valid until 0?5:\d\d\sAM$/
    );
  });

  it('that line is not on the sunset card at another time, and ʿIshāʾ says "better before", not "best"', async () => {
    await renderPage();
    await fireEvent.press(screen.getByRole('button', { name: /^Forbidden: At Sunset/ }));
    expect(screen.queryByTestId('asr-still-open')).toBeNull();
    expect(screen.getByTestId('pt-prayer-isha')).toHaveTextContent(/better before/);
    expect(screen.getByTestId('pt-prayer-isha')).not.toHaveTextContent(/best/);
    expect(screen.getByTestId('pt-prayer-asr')).toHaveTextContent(/\(best\)/);
  });

  it('a window opens to its note, hadith and sunnah.com link', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderPage();
    expect(screen.queryByText(/Sahih Muslim 831/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /Forbidden: Istiwa'/ }));
    expect(screen.getByText(/Sahih Muslim 831/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: /View on sunnah\.com/ }));
    expect(open).toHaveBeenCalledWith('https://sunnah.com/muslim:831');
  });

  it("another day's times come from core for that date, with nothing lit; one tap goes back", async () => {
    await renderPage();
    const fajr = () => screen.getByTestId('pt-prayer-fajr');
    for (let i = 0; i < 20; i++) await fireEvent.press(screen.getByTestId('pt-next-day'));
    const other = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, '2027-01-10');
    expect(screen.getByTestId('pt-day')).toHaveTextContent('Sun, Jan 10, 2027');
    expect(fajr()).toHaveTextContent(formatTime(other.fajr), { exact: false });
    expect(screen.getByTestId('pt-day-fast')).toHaveTextContent(formatTime(other.sehri), {
      exact: false,
    });
    expect(screen.queryByLabelText(/, Now|, Next/)).toBeNull();
    await fireEvent.press(screen.getByTestId('pt-today'));
    expect(screen.getByTestId('pt-day')).toHaveTextContent('Today');
    expect(screen.queryByTestId('pt-day-fast')).toBeNull();
    for (let i = 0; i < 20; i++) await fireEvent.press(screen.getByTestId('pt-previous-day'));
    expect(screen.getByTestId('pt-day')).toHaveTextContent('Tue, Dec 1, 2026');
  });

  it('changing the ʿAṣr school changes the times at once', async () => {
    const before = getAsrMadhab();
    await renderPage();
    const asrRow = () => screen.getByTestId('pt-prayer-asr');
    const asrText = () =>
      formatTime(calcPrayerTimes(DHAKA.latitude, DHAKA.longitude, dhakaAt(13)).asr);
    const first = asrText();
    expect(asrRow()).toHaveTextContent(first, { exact: false });
    await fireEvent.press(screen.getByTestId('pt-settings'));
    expect(mockPush).toHaveBeenCalledWith('/settings/place');
    const page = await openSettings();
    await fireEvent.press(screen.getByTestId('settings-asr'));
    const other = before === 'hanafi' ? 'standard' : 'hanafi';
    await fireEvent.press(screen.getByTestId(`pt-asr-${other}`));
    expect(getAsrMadhab()).toBe(other);
    await page.unmount();
    await renderPage();
    const second = asrText();
    expect(second).not.toBe(first);
    expect(asrRow()).toHaveTextContent(second, { exact: false });
    await act(async () => setAsrMadhab(before));
  });

  it('tapping the method or ʿAṣr school already selected saves it as the choice (web PrayerTimeSettings)', async () => {
    prefStore.remove('bustandeen_calc_method');
    prefStore.remove('bustandeen_asr_madhab');
    await openSettings();
    const [method, madhab] = [getCalcMethod(), getAsrMadhab()];
    await fireEvent.press(screen.getByTestId('settings-method'));
    await fireEvent.press(screen.getByTestId(`pt-method-${method}`));
    await fireEvent.press(screen.getByTestId('settings-asr'));
    await fireEvent.press(screen.getByTestId(`pt-asr-${madhab}`));
    expect(prefStore.getString('bustandeen_calc_method')).toBe(method);
    expect(prefStore.getString('bustandeen_asr_madhab')).toBe(madhab);
    // Saved: moving to London keeps the choice instead of London's usual ones.
    await act(async () => savePlace(LONDON));
    expect([getCalcMethod(), getAsrMadhab()]).toEqual([method, madhab]);
    await act(async () => {
      prefStore.remove('bustandeen_calc_method');
      prefStore.remove('bustandeen_asr_madhab');
    });
    expect(getCalcMethod()).not.toBe(method);
  });

  it("after ʿIshāʾ begins, this morning's Fajr is not marked next (tomorrow's is not in the list)", async () => {
    jest.setSystemTime(dhakaAt(19, 48));
    await renderPage();
    expect(screen.getByTestId('pt-prayer-fajr')).not.toHaveTextContent('Next', { exact: false });
    expect(screen.getByTestId('pt-prayer-isha')).toHaveTextContent('Current', { exact: false });
    // After Maghrib the fast card is tomorrow's, at the place (sehri, not bare Fajr).
    const tomorrow = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, '2026-12-22');
    const fast = screen.getByTestId('prayer-fast-times');
    expect(fast).toHaveTextContent("For tomorrow's fast", { exact: false });
    expect(fast).toHaveTextContent(formatTime(tomorrow.sehri), { exact: false });
    expect(fast).toHaveTextContent(formatTime(tomorrow.maghrib), { exact: false });
  });

  it('rows that are over keep their text at full strength (no fade), only the card is quieter', async () => {
    await renderPage();
    // 13:00: Fajr and the sunrise window are over, ʿAṣr is ahead.
    for (const id of ['pt-prayer-fajr', 'pt-forbidden-forbidden-sunrise']) {
      const row = screen.getByTestId(id);
      // NativeWind classes reach the view as `className` under Jest.
      expect(row.props.className).not.toMatch(/opacity-/);
      expect(row.props.className).toContain('bg-transparent');
    }
  });

  it('rows still to come stand off the page with a shadow; rows that are over stay flat', async () => {
    await renderPage();
    // 13:00: Dhuhr is current, ʿAṣr and the sunset window are ahead, Fajr is over.
    const shadowOf = (id: string) =>
      (screen.getByTestId(id).props.style as { boxShadow?: string } | undefined)?.boxShadow;
    for (const id of ['pt-prayer-dhuhr', 'pt-prayer-asr', 'pt-forbidden-forbidden-sunset']) {
      // An outer shadow; a card has the lit line of its top edge before it.
      expect(shadowOf(id)).toMatch(/(^|\), )0px \d+px/);
    }
    expect(screen.getByTestId('pt-prayer-asr').props.className).toContain('bg-surface');
    expect(shadowOf('pt-prayer-fajr')).toBeUndefined();
  });

  describe('Hijri date', () => {
    // A test record, not a real committee decision: Rajab 1448 began a day after Umm al-Qura's 10 December in BD.
    const LATE_RAJAB = {
      id: 'test-bd-rajab-1448',
      country: 'BD',
      hijriYear: 1448,
      hijriMonth: 7,
      startDate: '2026-12-11',
      effectiveFrom: '2026-12-10',
      offset: -1,
      note: '',
    };
    afterEach(() => {
      for (const k of [
        PREF_KEYS.hijriCountry,
        PREF_KEYS.moonSighting,
        PREF_KEYS.hijriOffset,
        PREF_KEYS.hijriManual,
      ]) {
        prefStore.remove(k);
      }
    });

    const withRecord = () => {
      prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
      prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([LATE_RAJAB]));
    };

    it("follows the country's moon-sighting record", async () => {
      withRecord();
      await renderPage();
      // 13:00 on 21 December: Umm al-Qura says 12 Rajab; Bangladesh began a day later.
      expect(screen.getByText('11 Rajab 1448 AH')).toBeTruthy();
      expect(screen.queryByText('12 Rajab 1448 AH')).toBeNull();
    });

    it('turns at Maghrib (17:19), not at midnight', async () => {
      withRecord();
      jest.setSystemTime(dhakaAt(17, 30));
      await renderPage();
      expect(screen.getByText('12 Rajab 1448 AH')).toBeTruthy();
    });

    it("the person's own offset wins over the record", async () => {
      withRecord();
      prefStore.setString(PREF_KEYS.hijriOffset, '1');
      prefStore.setString(PREF_KEYS.hijriManual, '1');
      await renderPage();
      expect(screen.getByText('13 Rajab 1448 AH')).toBeTruthy();
    });

    it('Automatic with no record for the country is plain Umm al-Qura', async () => {
      prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
      await renderPage();
      expect(screen.getByText('12 Rajab 1448 AH')).toBeTruthy();
    });

    it('is written in Bangla with Bangla digits', async () => {
      setLang('bn');
      withRecord();
      await renderPage();
      expect(screen.getByText('১১ রজব ১৪৪৮ হিজরি')).toBeTruthy();
    });
  });

  it('the settings show the place, the method and the ʿAṣr school as they are, and the place opens its page', async () => {
    await openSettings();
    expect(screen.getByTestId('settings-method')).toHaveAccessibleName(/^Calculation method: ./);
    expect(screen.getByTestId('settings-asr')).toHaveAccessibleName(/^ʿAṣr timing \(madhab\): ./);
    await fireEvent.press(screen.getByTestId('settings-place'));
    expect(mockPush).toHaveBeenLastCalledWith('/place');
  });

  it('no place: the "set your location" prompt with the picker, and no timeline', async () => {
    clearPlace();
    await renderPage();
    expect(screen.getByText('Set your location to see prayer times')).toBeOnTheScreen();
    expect(screen.getByTestId('place-locate')).toBeOnTheScreen();
    expect(screen.queryByTestId('prayer-timeline')).toBeNull();
    expect(screen.getByText('Set your location above to calculate prayer times')).toBeOnTheScreen();
  });

  it('a nafl window open now: its name and "Until" in the arch (Tahajjud before Fajr)', async () => {
    jest.setSystemTime(dhakaAt(4, 30, 22));
    await renderPage();
    const banner = screen.getByTestId('prayer-times-nafl-now');
    expect(banner).toHaveTextContent('Tahajjud time', { exact: false });
    const fajr = calcPrayerTimes(DHAKA.latitude, DHAKA.longitude, dhakaAt(4, 30, 22)).fajr;
    expect(banner).toHaveTextContent(`Until ${formatTime(fajr)}`, { exact: false });
    expect(screen.queryByTestId('prayer-times-forbidden-now')).toBeNull();
  });

  it('a forbidden window open now takes the place of the nafl line, with its end', async () => {
    jest.setSystemTime(dhakaAt(11, 50));
    await renderPage();
    expect(screen.getByTestId('prayer-times-forbidden-now')).toHaveTextContent(
      "Forbidden: Istiwa' (Solar Zenith)",
      { exact: false }
    );
    expect(screen.queryByTestId('prayer-times-nafl-now')).toBeNull();
  });

  it("the country's timetable note in settings (Bangladesh is matched to its published timetable)", async () => {
    await openSettings();
    expect(screen.queryByTestId('calc-method-matched')).toBeTruthy();
  });

  it('names the country also where the phone has no country names (Hermes)', async () => {
    const names = jest.spyOn(Intl, 'DisplayNames').mockImplementation(() => {
      throw new Error('not on Hermes');
    });
    savePlace(DHAKA);
    prefStore.setString(PREF_KEYS.calcMethod, 'MuslimWorldLeague');
    prefStore.setString('bustandeen_prayer_defaults_suggest', '1');
    try {
      await render(<DefaultsSuggestion />);
      expect(screen.getAllByText(/Bangladesh/).length).toBeGreaterThan(0);
      expect(screen.queryByText(/\bBD\b/)).toBeNull();
      await screen.unmount();

      prefStore.setString(PREF_KEYS.calcMethod, 'Karachi');
      await render(
        <ToastProvider>
          <PrayerTimeSettings />
        </ToastProvider>
      );
      expect(screen.getByText(/^In Bangladesh, these times are matched/)).toBeOnTheScreen();
      expect(screen.queryByText(/\bBD\b/)).toBeNull();
    } finally {
      names.mockRestore();
      prefStore.remove('bustandeen_prayer_defaults_suggest');
    }
  });

  it("a place on another zone: the place's clock and its label", async () => {
    savePlace(LONDON);
    await loadZoneLookup();
    await renderPage();
    // 13:00 in Dhaka is 07:00 in London.
    expect(screen.getByTestId('prayer-times-clock')).toHaveTextContent('07:00:00 AM');
    expect(screen.getByText('London time')).toBeOnTheScreen();
    await act(async () => setLang('bn'));
    expect(screen.getByText('London-এর সময়')).toBeOnTheScreen();
    await act(async () => setLang('en'));
  });

  it('Bangla: Bangla digits on the clock and the times', async () => {
    setLang('bn');
    await renderPage();
    expect(screen.getByTestId('prayer-times-clock')).toHaveTextContent(digits('01:00:00', 'bn'), {
      exact: false,
    });
    await act(async () => setLang('en'));
  });
});
