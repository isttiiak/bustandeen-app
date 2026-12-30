import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  calcPrayerTimesForDay,
  countryAt,
  foreignPlaceZone,
  formatTime,
  getAsrMadhab,
  getCalcMethod,
  regionCountry,
  loadZoneLookup,
  placeZone,
  resetZoneLookupForTests,
  setAsrMadhab,
  setCalcMethod,
} from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';

import { useSafetyMinutes, useTimetable } from '@/features/fasting/hooks/useTimetable';
import { FastingReminders } from '@/features/notifications/hooks/useFastingReminderSync';
import { PrayerReminders } from '@/features/notifications/hooks/usePrayerReminderSync';
import {
  chooseIftarReminder,
  choosePrayerReminders,
  chooseSuhoorReminders,
  resetRemindersForTests,
} from '@/features/notifications/store';
import { PlaceScreen } from '@/features/place/screens/PlaceScreen';
import { clearPlace, savePlace, startPrayerPlace } from '@/features/place/store';
import { SettingsSheet } from '@/features/prayer-times/components/SettingsSheet';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { ToastProvider } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

// WEB-12: places inside Bangladesh that the zone map takes for India. Core 0.17.0 asks an outline of Bangladesh. The
// phone is on Dhaka's clock (jest.globalSetup) unless a test says so. Coordinates: GeoNames, as in the website's tests.

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
}));
jest.mock('@/platform/location', () => ({ getOneFix: jest.fn() }));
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
jest.mock('@/features/fasting/hooks/useFastingWrites', () => ({
  useFastHistory: () => ({ data: undefined, isError: false }),
  useFastingWrites: () => ({ ops: mockNoOps }),
}));
const mockNoOps: never[] = [];

interface Waiting {
  identifier: string;
  content: { title: string; body?: string };
  trigger: { date: Date };
}
const { __phone: phone } = jest.requireMock('expo-notifications') as {
  __phone: { waiting: Map<string, Waiting>; shown: boolean; exact: boolean; muted: string[] };
};

const at = (name: string, latitude: number, longitude: number) => ({ name, latitude, longitude });
const KURIGRAM = at('Kurigram, Bangladesh', 25.81158, 89.64284);
const KHAGRACHHARI = at('Khagrachhari, Bangladesh', 23.10787, 91.97007);
const RANGAMATI = at('Rangamati, Bangladesh', 22.64317, 92.19186);
const RANGPUR = at('Rangpur, Bangladesh', 25.74664, 89.25166);
const KHOWAI = at('Khowai, India', 24.07964, 91.59972);
/** About 300 m inside Bangladesh: here the phone decides the clock, and the 3 minutes always stay. */
const CROSSING = at('Benapole crossing', 23.0402, 88.8875);
/** On the line with Myanmar, which has no usual method in core's table (the website's own test point). */
const MYANMAR_LINE = at('Myanmar border', 20.6, 92.404);
const DAY = '2027-02-09';
const MIN = 60_000;

const timesOf = (p: typeof KURIGRAM, day = DAY) =>
  calcPrayerTimesForDay(p.latitude, p.longitude, day);
/** The phone's zone as core reads it: its name and its offset. */
function phoneOn(zone: 'Asia/Kolkata' | 'Asia/Yangon') {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions;
  const name = jest
    .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
    .mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: zone };
    });
  const offset = jest
    .spyOn(Date.prototype, 'getTimezoneOffset')
    .mockReturnValue(zone === 'Asia/Yangon' ? -390 : -330);
  return () => {
    name.mockRestore();
    offset.mockRestore();
  };
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 60))));
const saveOldZone = (p: typeof KURIGRAM, zone: string) =>
  prefStore.setString(
    'bustandeen_place_zone',
    JSON.stringify({ lat: p.latitude, lng: p.longitude, zone })
  );

function Minutes() {
  const m = useSafetyMinutes();
  return <Text testID="minutes">{m ? `${m.suhoor}/${m.iftar}` : 'none'}</Text>;
}
const minutes = async () => {
  await render(<Minutes />);
  const text = screen.getByTestId('minutes').props.children as string;
  await screen.unmount();
  return text;
};
const settingsNote = async () => {
  await render(
    <ToastProvider>
      <SettingsSheet visible onClose={() => undefined} />
    </ToastProvider>
  );
  const note = screen.queryByTestId('calc-method-matched')?.props.children as string | undefined;
  await screen.unmount();
  return note ?? null;
};

beforeEach(async () => {
  setLang('en');
  prefStore.remove(PREF_KEYS.calcMethod);
  await loadZoneLookup();
});
afterEach(() => {
  clearPlace();
  prefStore.remove('bustandeen_place_zone');
});

describe('suhoor and iftar on 9 February 2027', () => {
  it.each([
    [KURIGRAM, '05:20 AM', '05:53 PM'],
    [KHAGRACHHARI, '05:09 AM', '05:47 PM'],
    [RANGAMATI, '05:08 AM', '05:47 PM'],
    [RANGPUR, '05:22 AM', '05:55 PM'],
  ])("$name: Bangladesh's clock and the 3 minutes", async (place, suhoor, iftar) => {
    savePlace(place);
    const { sehri, fajr, sunset, maghrib } = timesOf(place);
    expect([formatTime(sehri), formatTime(maghrib)]).toEqual([suhoor, iftar]);
    expect([+fajr - +sehri, +maghrib - +sunset]).toEqual([3 * MIN, 3 * MIN]);
    expect(placeZone(place.latitude, place.longitude)).toBe('Asia/Dhaka');
    // No "Kurigram time" beside a time.
    expect(foreignPlaceZone()).toBeNull();
    expect(await minutes()).toBe('3/3');
    expect(await settingsNote()).toMatch(/^In Bangladesh, these times are matched/);
  });

  it("at the crossing: the phone's clock, the same moments and the minutes on both", async () => {
    // Real clocks, each in its own process: a zone cannot be changed inside Jest.
    const shown = (zone: string) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [
            '-e',
            `const c = require('./packages/core/dist/cjs/index.js');
             const map = require('@photostructure/tz-lookup');
             const kv = new Map([['bustandeen_location', '${JSON.stringify(CROSSING)}']]);
             c.configureCore({
               kv: { getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => kv.set(k, v), removeItem: (k) => kv.delete(k) },
               t: (_k, d) => d, language: () => 'en', now: () => new Date(),
               loadZoneLookup: async () => map.default ?? map,
             });
             c.loadZoneLookup().then(() => {
               const t = c.calcPrayerTimesForDay(${CROSSING.latitude}, ${CROSSING.longitude}, '${DAY}');
               console.log(JSON.stringify([c.formatTime(t.sehri), c.formatTime(t.maghrib), +t.sehri, +t.maghrib]));
             });`,
          ],
          { cwd: join(__dirname, '..', '..'), encoding: 'utf8', env: { ...process.env, TZ: zone } }
        )
      ) as [string, string, number, number];
    const dhaka = shown('Asia/Dhaka');
    const kolkata = shown('Asia/Kolkata');
    expect(dhaka.slice(0, 2)).toEqual(['05:21 AM', '06:00 PM']);
    expect(kolkata.slice(0, 2)).toEqual(['04:51 AM', '05:30 PM']);
    expect(kolkata.slice(2)).toEqual(dhaka.slice(2));
  });

  it("at the crossing: the timetable's and the settings' notes agree with the times, on both clocks", async () => {
    savePlace(CROSSING);
    expect(countryAt(CROSSING.latitude, CROSSING.longitude)).toBe('BD');
    expect(await minutes()).toBe('3/3');
    const back = phoneOn('Asia/Kolkata');
    try {
      // The place's own country follows the phone, for everything but these minutes.
      expect(countryAt(CROSSING.latitude, CROSSING.longitude)).toBe('IN');
      const { sehri, fajr, sunset, maghrib } = timesOf(CROSSING);
      expect([+fajr - +sehri, +maghrib - +sunset]).toEqual([3 * MIN, 3 * MIN]);
      expect(await minutes()).toBe('3/3');
      expect(await settingsNote()).toMatch(/^In Bangladesh, these times are matched/);
    } finally {
      back();
    }
  });

  // Core 0.18.0: the minutes only go with Bangladesh's own method, so its defaults hold there on any phone.
  it("at the Myanmar border, nothing chosen: Bangladesh's defaults, minutes and notes on both clocks", async () => {
    const read = async () => {
      clearPlace();
      savePlace(MYANMAR_LINE);
      const { fajr, sehri, maghrib } = timesOf(MYANMAR_LINE);
      return {
        defaults: [getCalcMethod(), getAsrMadhab()],
        moments: [fajr, sehri, maghrib].map((d) => d.getTime()),
        early: (fajr.getTime() - sehri.getTime()) / MIN,
        minutes: await minutes(),
        note: await settingsNote(),
      };
    };
    const here = await read();
    const back = phoneOn('Asia/Yangon');
    try {
      const there = await read();
      expect(there).toEqual(here);
      expect(there.defaults).toEqual(['Karachi', 'hanafi']);
      expect(there.early).toBe(3);
      expect(there.minutes).toBe('3/3');
      expect(there.note).toContain('Bangladesh');
      expect(new Date(there.moments[1]!).toISOString()).toMatch(/^2027-02-08T23:06/);
    } finally {
      back();
    }
  });

  it('at the Myanmar border a saved choice wins, and further away nothing changes', () => {
    const back = phoneOn('Asia/Yangon');
    try {
      savePlace(MYANMAR_LINE);
      // The country behind the automatic Hijri date is still the place's own: none is known for Myanmar.
      expect(regionCountry()).toBeNull();
      setCalcMethod('MoonsightingCommittee');
      setAsrMadhab('standard');
      expect([getCalcMethod(), getAsrMadhab()]).toEqual(['MoonsightingCommittee', 'standard']);
      prefStore.remove(PREF_KEYS.calcMethod);
      prefStore.remove(PREF_KEYS.asrMadhab);
      savePlace(at('Inside Myanmar', 21.8, 92.75));
      expect([getCalcMethod(), getAsrMadhab()]).toEqual(['MoonsightingCommittee', 'standard']);
    } finally {
      prefStore.remove(PREF_KEYS.calcMethod);
      prefStore.remove(PREF_KEYS.asrMadhab);
      back();
    }
  });

  it("Khowai, India, on a phone from there: India's clock and none of Bangladesh's minutes", async () => {
    const back = phoneOn('Asia/Kolkata');
    try {
      savePlace(KHOWAI);
      const { sehri, fajr, sunset, maghrib } = timesOf(KHOWAI);
      expect(placeZone(KHOWAI.latitude, KHOWAI.longitude)).toBe('Asia/Kolkata');
      expect(foreignPlaceZone()).toBeNull();
      expect([+fajr - +sehri, +maghrib - +sunset]).toEqual([0, 0]);
      expect(await minutes()).toBe('none');
      expect(await settingsNote()).toBeNull();
    } finally {
      back();
    }
  });
});

describe('a phone that kept the old answer', () => {
  it('is right from the first moment, before the zone map has loaded and without a network', () => {
    resetZoneLookupForTests();
    saveOldZone(KURIGRAM, 'Asia/Kolkata');
    prefStore.setString(PREF_KEYS.location, JSON.stringify(KURIGRAM));
    const { sehri, maghrib } = timesOf(KURIGRAM);
    expect([formatTime(sehri), formatTime(maghrib)]).toEqual(['05:20 AM', '05:53 PM']);
    expect(foreignPlaceZone()).toBeNull();
  });

  it('and the saved zone itself is put right once the map has loaded', () => {
    saveOldZone(KURIGRAM, 'Asia/Kolkata');
    expect(placeZone(KURIGRAM.latitude, KURIGRAM.longitude)).toBe('Asia/Dhaka');
    expect(prefStore.getString('bustandeen_place_zone')).toContain('Asia/Dhaka');
  });

  describe('its waiting reminders', () => {
    beforeEach(() => {
      jest.useFakeTimers({
        now: new Date('2027-02-08T12:00:00+06:00'),
        doNotFake: [
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'setImmediate',
          'clearImmediate',
          'queueMicrotask',
          'nextTick',
          'performance',
        ],
      });
      Object.assign(phone, { shown: true, exact: true, muted: [] });
      phone.waiting.clear();
      prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
      prefStore.setString(PREF_KEYS.location, JSON.stringify(KURIGRAM));
      saveOldZone(KURIGRAM, 'Asia/Kolkata');
    });
    afterEach(() => {
      resetRemindersForTests();
      prefStore.remove(PREF_KEYS.hijriCountry);
      jest.useRealTimers();
    });

    it('are set again when the app starts, with no screen opened', async () => {
      const { sehri, maghrib, fajr } = timesOf(KURIGRAM);
      // As core 0.16.0 set them: 3 minutes off, and India's clock in the words.
      const old = (id: string, title: string, date: Date) =>
        phone.waiting.set(id, { identifier: id, content: { title }, trigger: { date } });
      const suhoor = `fasting:${DAY}-suhoor`;
      // Set again under the name that says its minutes.
      const suhoorNow = `${suhoor}30`;
      const iftar = `fasting:${DAY}-iftar`;
      const fajrId = `prayer:${DAY}-fajr`;
      old(suhoor, 'Suhoor ends at 04:53 AM', new Date(+sehri + 3 * MIN - 30 * MIN));
      old(iftar, 'Iftar: Maghrib at 05:20 PM', new Date(+maghrib - 3 * MIN));
      old(fajrId, 'Fajr, 04:53 AM (Kurigram)', fajr);
      chooseSuhoorReminders([30]);
      chooseIftarReminder(true);
      choosePrayerReminders(true);

      await render(
        <>
          <FastingReminders />
          <PrayerReminders />
        </>
      );
      await settle();
      await settle();

      expect(+phone.waiting.get(suhoorNow)!.trigger.date).toBe(+sehri - 30 * MIN);
      expect(+phone.waiting.get(iftar)!.trigger.date).toBe(+maghrib);
      expect(phone.waiting.get(suhoorNow)!.content.title).toBe('Suhoor ends at 05:20 AM');
      expect(phone.waiting.get(iftar)!.content.title).toBe('Iftar: Maghrib at 05:53 PM');
      expect(phone.waiting.get(fajrId)!.content.title).toBe('Fajr, 05:23 AM');
      expect(phone.waiting.has(suhoor)).toBe(false);
      const words = [...phone.waiting.values()].map((r) => r.content.title);
      expect(words.length).toBeGreaterThan(28);
      expect(words.filter((w) => w.includes('Kurigram'))).toEqual([]);
      await screen.unmount();
    });
  });
});

describe("the phone's zone changes while the timetable is open", () => {
  const seen = new Set<unknown>();
  const days = [{ date: DAY, dayNumber: 1 }] as unknown as Parameters<typeof useTimetable>[0];
  function Rows() {
    seen.add(useTimetable(days, null, DAY));
    return null;
  }

  it('the times are written again: on return to the app, once a minute, and only for a change', async () => {
    const returned = jest.spyOn(AppState, 'addEventListener');
    const everyMinute = jest.spyOn(global, 'setInterval').mockReturnValue(0 as never);
    savePlace(CROSSING);
    await settle();
    startPrayerPlace();
    const back = returned.mock.calls.at(-1)![1] as (state: string) => void;
    const [tick, ms] = everyMinute.mock.calls.at(-1)! as [() => void, number];
    everyMinute.mockRestore();
    returned.mockRestore();
    expect(ms).toBe(MIN);

    await settle();
    await render(<Rows />);
    seen.clear();
    await act(async () => (back('active'), tick()));
    expect(seen.size).toBe(0);

    const dhakaAgain = phoneOn('Asia/Kolkata');
    try {
      await act(async () => back('active'));
      expect(seen.size).toBe(1);
      await act(async () => tick());
      expect(seen.size).toBe(1);
    } finally {
      dhakaAgain();
    }
    await act(async () => tick());
    expect(seen.size).toBe(2);
    await screen.unmount();
  });
});

it('the border data keeps its OpenStreetMap notice in both copies the app holds', () => {
  for (const kind of ['esm', 'cjs']) {
    const file = join(__dirname, `../../packages/core/dist/${kind}/bangladeshBorder.generated.js`);
    const head = readFileSync(file, 'utf8').slice(0, 900);
    expect(head).toContain('OpenStreetMap contributors, https://www.openstreetmap.org/copyright');
    expect(head).toContain('https://opendatacommons.org/licenses/odbl/1-0/');
    expect(head).toContain('NOT under the MIT licence');
  }
});

it.each([
  ['en' as const, /The border of Bangladesh: © OpenStreetMap contributors.*Open Database License/],
  ['bn' as const, /বাংলাদেশের সীমান্তরেখা: © OpenStreetMap অবদানকারীরা.*Open Database License/],
])(
  'the place screen credits OpenStreetMap for the border, with both links (%s)',
  async (lang, words) => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    setLang(lang);
    await render(
      <ToastProvider>
        <PlaceScreen />
      </ToastProvider>
    );
    expect(screen.getByText(words)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'OpenStreetMap' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Open Database License' }));
    expect(open.mock.calls.map(([url]) => url)).toEqual([
      'https://www.openstreetmap.org/copyright',
      'https://opendatacommons.org/licenses/odbl/1-0/',
    ]);
    open.mockRestore();
  }
);
