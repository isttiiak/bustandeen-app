import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  calcPrayerTimesForDay,
  formatTime,
  getNight,
  getPrayerEndTime,
  loadZoneLookup,
  setAsrMadhab,
  setCalcMethod,
} from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { PrayerRemindersRow } from '@/features/notifications/components/PrayerRemindersRow';
import { timeOver } from '@/features/home/logic/todayTimeline';
import {
  PrayerReminders,
  prayerEndsAt,
  prayerEndText,
  prayerTimesAt,
} from '@/features/notifications/hooks/usePrayerReminderSync';
import {
  planPrayerReminders,
  PRAYER_HORIZON_DAYS,
  PRAYERS,
} from '@/features/notifications/logic/prayerReminders';
import { PrayerRemindersScreen } from '@/features/notifications/screens/PrayerRemindersScreen';
import {
  choosePrayerReminder,
  choosePrayerReminders,
  refreshReminderPermissions,
  resetRemindersForTests,
} from '@/features/notifications/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { bumpPrayerSettings } from '@/features/prayer-times/settingsStore';
import { setLang } from '@/features/settings/langStore';
import { i18n } from '@/lib/i18n';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { setReminders } from '@/platform/reminders';

// Reminders at the five prayer times (N-01, without adhan). Monday 4 January 2027, 14:00 in Dhaka, unless a test says so.

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, canGoBack: () => true, back: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/auth/store', () => ({
  useAuth: () => ({ status: 'guest' }),
  authStore: () => ({ get: () => ({ status: 'guest' }), subscribe: () => () => true }),
}));

interface Waiting {
  identifier: string;
  content: { title: string; body?: string };
  trigger: { date: Date; channelId: string };
}
const notifications = jest.requireMock('expo-notifications') as {
  scheduleNotificationAsync: (r: Waiting) => Promise<string>;
  __phone: {
    waiting: Map<string, Waiting>;
    shown: boolean;
    canAskAgain: boolean;
    exact: boolean;
    asked: number;
    muted: string[];
  };
};
const phone = notifications.__phone;

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const SYLHET = { latitude: 24.8949, longitude: 91.8687, name: 'Sylhet, Bangladesh' };
const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
const TROMSO = { latitude: 69.6492, longitude: 18.9553, name: 'Tromsø, Norway' };
const NOW = '2027-01-04T08:00:00Z';
const timesOf = (day: string, p = DHAKA) => calcPrayerTimesForDay(p.latitude, p.longitude, day);
const ids = () =>
  [...phone.waiting.keys()].filter((k) => k.startsWith('prayer:')).map((k) => k.slice(7));
const waiting = (id: string) => phone.waiting.get(`prayer:${id}`);
/** The days are worked out in steps, one timer turn each: enough turns pass here for all of them, on a machine of any
 *  speed (a fixed pause was too short on a busy one). */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 100; i++) await new Promise((r) => setTimeout(r, 0));
  });
const start = async () => {
  const view = await render(<PrayerReminders />);
  await settle();
  return view;
};
const plan = (over: Partial<Parameters<typeof planPrayerReminders>[0]> = {}) =>
  planPrayerReminders({
    now: new Date(NOW),
    from: '2027-01-04',
    prayers: PRAYERS,
    timesOf: prayerTimesAt(DHAKA),
    iftarDays: new Set(),
    ...over,
  });

beforeAll(async () => {
  await loadZoneLookup();
});
beforeEach(() => {
  jest.useFakeTimers({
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
  jest.setSystemTime(new Date(NOW));
  Object.assign(phone, { shown: true, canAskAgain: true, exact: true, asked: 0, muted: [] });
  phone.waiting.clear();
  mockPush.mockClear();
  setLang('en');
  savePlace(DHAKA);
  setCalcMethod('Karachi');
  setAsrMadhab('hanafi');
});
afterEach(() => {
  resetRemindersForTests();
  clearPlace();
  prefStore.remove(PREF_KEYS.calcMethod);
  prefStore.remove(PREF_KEYS.asrMadhab);
  jest.useRealTimers();
});

describe('when a salat ends', () => {
  it('of an Asr is sunset, as Home counts it, not the start of the disliked last minutes', () => {
    const day = calcPrayerTimesForDay(DHAKA.latitude, DHAKA.longitude, '2027-01-04');
    const { asr } = prayerEndsAt(DHAKA)('2027-01-04');
    expect(+asr!.end).toBe(+day.sunset);
    expect(+asr!.best!).toBe(+day.sunset - 17 * 60_000);
    expect(timeOver('asr', day, new Date(+asr!.end - 1))).toBe(false);
    expect(timeOver('asr', day, asr!.end)).toBe(true);
  });
  it('of an Asr that begins in those last minutes is still sunset, with no best time', () => {
    // Near the Arctic Circle, Asr begins 16 minutes before the sun sets.
    const north = { ...TROMSO, latitude: 67.25 };
    const day = calcPrayerTimesForDay(north.latitude, north.longitude, '2027-01-02');
    expect(+day.sunset - +day.asr).toBe(16 * 60_000);
    expect(prayerEndsAt(north)('2027-01-02').asr).toEqual({ end: day.sunset });
  });
  it('is left out where the sun gives no time for it, or for its end', () => {
    const ends = prayerEndsAt(TROMSO)('2027-06-20');
    for (const p of ['fajr', 'maghrib', 'isha'] as const) expect(ends[p]).toBeNull();
    expect(+ends.dhuhr!.end).toBe(+timesOf('2027-06-20', TROMSO).asr);
  });
  it('of an Isha is the Fajr that follows it, also on a short summer night', () => {
    const { isha } = prayerEndsAt(LONDON)('2027-05-20');
    expect(+isha!.end).toBe(+timesOf('2027-05-21', LONDON).fajr);
    // The middle of that night, counted from sunset (core 0.20.0), is before Isha begins: only its end is said.
    expect(isha).toEqual({ end: isha!.end });
  });
  it('of an Isha is better before the middle of the night: 23:22 in Dhaka on 2 January 2027', () => {
    const { isha } = prayerEndsAt(DHAKA)('2027-01-02');
    expect(formatTime(isha!.better!)).toMatch(/^11:22\sPM$/);
    expect(isha!.best).toBeUndefined();
    const text = (lang: 'en' | 'bn') =>
      prayerEndText(isha!, lang, i18n.getFixedT(lang)).replace(/\s/g, ' ');
    expect(text('en')).toMatch(/^Better before 11:22 PM, ends 0?5:\d\d AM$/);
    expect(text('bn')).toMatch(/^১১:২২ .*-এর আগে পড়া উত্তম, শেষ ০?৫:/);
  });
  it('of an Asr says both ends in the words of Home', () => {
    const { asr } = prayerEndsAt(DHAKA)('2027-01-02');
    const text = (lang: 'en' | 'bn') =>
      prayerEndText(asr!, lang, i18n.getFixedT(lang)).replace(/\s/g, ' ');
    expect(text('en')).toMatch(/^Best until 0?5:06 PM, ends at sunset 0?5:23 PM$/);
    expect(text('bn')).toMatch(/^উত্তম সময় ০?৫:০৬ PM পর্যন্ত, শেষ সূর্যাস্তে ০?৫:২৩ PM$/);
  });
  it('is not said where Isha and Fajr fall on the same minute', () => {
    expect(+timesOf('2027-06-20', LONDON).isha).toBe(+timesOf('2027-06-21', LONDON).fajr);
    expect(prayerEndsAt(LONDON)('2027-06-20').isha).toBeNull();
  });
});

describe('the plan', () => {
  it('has the five prayers of a day at the times of core', () => {
    const day = plan().filter((r) => r.id.startsWith('2027-01-05'));
    expect(day.map((r) => r.prayer)).toEqual([...PRAYERS]);
    for (const r of day) expect(+r.fireAt).toBe(+timesOf('2027-01-05')[r.prayer]);
  });
  it('starts with what is still to come today, and goes 60 days on', () => {
    const all = plan();
    expect(all[0]!.id).toBe('2027-01-04-asr');
    expect(all).toHaveLength(PRAYER_HORIZON_DAYS * 5 - 2);
    expect(all.at(-1)!.id).toBe('2027-03-04-isha');
    // Android allows an app 500 waiting alarms.
    expect(all.length + 28).toBeLessThan(400);
  });
  it('says that it is the last day on that day only', () => {
    const last = plan().filter((r) => r.last);
    expect(last.map((r) => r.id.slice(0, 10))).toEqual(Array(5).fill('2027-03-04'));
  });
  it('leaves out a prayer that was not chosen', () => {
    const some = plan({ prayers: ['fajr', 'isha'], days: 2 });
    expect(some.map((r) => r.id)).toEqual([
      '2027-01-04-isha',
      '2027-01-05-fajr',
      '2027-01-05-isha',
    ]);
    expect(plan({ prayers: [] })).toEqual([]);
  });
  it("leaves Maghrib to the iftar reminder on that reminder's days", () => {
    const got = plan({ iftarDays: new Set(['2027-01-05']), days: 3 }).map((r) => r.id);
    expect(got).toContain('2027-01-04-maghrib');
    expect(got).not.toContain('2027-01-05-maghrib');
    expect(got).toContain('2027-01-06-maghrib');
    expect(got).toContain('2027-01-05-fajr');
  });
  it('marks the Dhuhr of a Friday only', () => {
    const fridays = plan({ days: 7 }).filter((r) => r.friday);
    expect(fridays.map((r) => r.id)).toEqual(['2027-01-08-dhuhr']);
  });
  it('keeps an Isha that begins after midnight on its own date, once', () => {
    const isha = timesOf('2027-06-20', LONDON).isha;
    expect(isha.getUTCDate()).toBe(21);
    const from = { timesOf: prayerTimesAt(LONDON), days: 2 };
    for (const before of [1, 30, 600]) {
      const now = new Date(+isha - before * 60_000);
      for (const day of ['2027-06-20', '2027-06-21']) {
        const got = plan({ ...from, now, from: day }).filter((r) => +r.fireAt === +isha);
        expect(got.filter((r) => r.prayer === 'isha').map((r) => r.id)).toEqual([
          '2027-06-20-isha',
        ]);
      }
    }
  });
  it('leaves out only the prayers the sun gives no time for', () => {
    const got = plan({
      now: new Date('2027-06-20T00:00:00Z'),
      from: '2027-06-20',
      timesOf: prayerTimesAt(TROMSO),
      days: 1,
    });
    expect(got.map((r) => r.prayer)).toEqual(['dhuhr', 'asr']);
  });
  it('knows nothing of Rayhanah days, the Salat record or gender', () => {
    for (const f of [
      'logic/prayerReminders.ts',
      'hooks/usePrayerReminderSync.ts',
      'screens/PrayerRemindersScreen.tsx',
    ]) {
      const code = readFileSync(join(__dirname, '../features/notifications', f), 'utf8');
      const imports = code.match(/from '[^']+'/g)!.join('\n');
      expect(imports).not.toMatch(/rayhanah|features\/salat|features\/auth|cycle|profile/i);
      expect(code).not.toMatch(/useRayhanah|excused|female/);
    }
  });
});

describe('the waiting reminders', () => {
  it('none until they are turned on, and none after they are turned off', async () => {
    await start();
    expect(ids()).toEqual([]);
    await act(async () => choosePrayerReminders(true));
    await settle();
    expect(ids()).toHaveLength(298);
    expect(waiting('2027-01-04-asr')).toMatchObject({
      content: { title: 'Asr, 03:49 PM' },
      trigger: { channelId: 'prayer-reminders-2' },
    });
    // When it ends, by core: Asr at sunset and Isha at Fajr, each with its earlier end before that.
    const today = timesOf('2027-01-04');
    const at = (d: Date) => formatTime(d);
    expect(waiting('2027-01-04-asr')!.content.body).toBe(
      `Best until ${at(getPrayerEndTime('asr', today, DHAKA))}, ends at sunset ${at(today.sunset)}`
    );
    const night = getNight(today, DHAKA);
    expect(+night.end).toBe(+timesOf('2027-01-05').fajr);
    expect(waiting('2027-01-04-isha')!.content.body).toBe(
      `Better before ${at(night.middle)}, ends ${at(night.end)}`
    );
    expect(waiting('2027-01-05-fajr')!.content.body).toBe(
      `Ends ${at(timesOf('2027-01-05').sunrise)}`
    );
    expect(waiting('2027-01-08-dhuhr')!.content.title).toBe("Dhuhr / Jumu'ah, 12:06 PM");
    expect(waiting('2027-03-04-isha')!.content.body).toMatch(
      /^Better before .*, ends .*\nThis is the last day of reminders\. Open the app to set the next ones\.$/
    );
    await act(async () => choosePrayerReminders(false));
    await settle();
    expect(ids()).toEqual([]);
  });
  it('one prayer can be taken out and put back', async () => {
    choosePrayerReminders(true);
    await start();
    await act(async () => choosePrayerReminder('fajr', false));
    await settle();
    expect(ids().filter((i) => i.endsWith('fajr'))).toEqual([]);
    expect(waiting('2027-01-05-dhuhr')).toBeDefined();
    await act(async () => choosePrayerReminder('fajr', true));
    await settle();
    expect(waiting('2027-01-05-fajr')).toBeDefined();
  });
  it('follow the place and the Asr school', async () => {
    choosePrayerReminders(true);
    await start();
    await act(async () => savePlace(SYLHET));
    await settle();
    const day = '2027-01-05';
    expect(+waiting(`${day}-asr`)!.trigger.date).toBe(+timesOf(day, SYLHET).asr);
    const maghrib = +waiting(`${day}-maghrib`)!.trigger.date;
    const asr = +waiting(`${day}-asr`)!.trigger.date;
    await act(async () => {
      setAsrMadhab('standard');
      bumpPrayerSettings();
    });
    await settle();
    expect(+waiting(`${day}-asr`)!.trigger.date).toBeLessThan(asr);
    expect(+waiting(`${day}-maghrib`)!.trigger.date).toBe(maghrib);
    await act(async () => clearPlace());
    await settle();
    expect(ids()).toEqual([]);
  });
  it('one at Maghrib with an iftar reminder: it goes, and comes back with it', async () => {
    choosePrayerReminders(true);
    await start();
    const iftar = { id: '2027-01-05-iftar', fireAt: timesOf('2027-01-05').maghrib, title: 'x' };
    const set = (r: (typeof iftar)[]) =>
      act(async () => void (await setReminders('fasting', r, { channelName: 'Reminders' })));
    await set([iftar]);
    await settle();
    expect(waiting('2027-01-05-maghrib')).toBeUndefined();
    expect(waiting('2027-01-06-maghrib')).toBeDefined();
    expect(phone.waiting.has('fasting:2027-01-05-iftar')).toBe(true);
    await set([]);
    await settle();
    expect(waiting('2027-01-05-maghrib')).toBeDefined();
  });
  it("Maghrib's own comes when the iftar reminders are turned off in the phone's settings", async () => {
    const iftar = { id: '2027-01-05-iftar', fireAt: timesOf('2027-01-05').maghrib, title: 'x' };
    await setReminders('fasting', [iftar], { channelName: 'Reminders' });
    phone.muted = ['fasting-reminders-2'];
    choosePrayerReminders(true);
    await start();
    expect(waiting('2027-01-05-maghrib')).toBeDefined();
  });
  it("none while they are turned off in the phone's settings, and back after", async () => {
    choosePrayerReminders(true);
    await start();
    for (const off of [{ shown: false }, { shown: true, muted: ['prayer-reminders-2'] }]) {
      Object.assign(phone, off);
      await act(async () => refreshReminderPermissions());
      await settle();
      expect(ids()).toEqual([]);
      Object.assign(phone, { shown: true, muted: [] });
      await act(async () => refreshReminderPermissions());
      await settle();
      expect(ids()).toHaveLength(298);
    }
  });
  it('are not all set again when nothing changed, but are when they can now be on time', async () => {
    phone.exact = false;
    choosePrayerReminders(true);
    await start();
    const spy = jest.spyOn(notifications, 'scheduleNotificationAsync');
    await act(async () => bumpPrayerSettings());
    await settle();
    expect(spy).not.toHaveBeenCalled();
    phone.exact = true;
    await act(async () => refreshReminderPermissions());
    await settle();
    expect(spy).toHaveBeenCalledTimes(298);
    spy.mockRestore();
  });
  it('an older change that is still being set gives way to a newer one', async () => {
    choosePrayerReminders(true);
    await start();
    await act(async () => {
      savePlace(SYLHET);
    });
    await act(async () => choosePrayerReminders(false));
    await settle();
    expect(ids()).toEqual([]);
  });
  it('are in Bangla when the app is, and name the place when the phone is on another zone', async () => {
    choosePrayerReminders(true);
    setLang('bn');
    await start();
    expect(waiting('2027-01-04-asr')!.content.title).toMatch(/^আসর, ০৩:৪৯/);
    await act(async () => {
      setLang('en');
      // Tests run in one zone; a place on another clock is the same case.
      savePlace({ latitude: -33.8688, longitude: 151.2093, name: 'Sydney, Australia' });
    });
    await settle();
    expect(waiting('2027-01-05-asr')!.content.title).toMatch(/^Asr, .+ \(Sydney\)$/);
  });
});

describe('the page', () => {
  const open = async () => {
    await render(<PrayerRemindersScreen />);
    await settle();
  };
  const press = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  it('is off at first, then has the five prayers with their times', async () => {
    await open();
    expect(screen.getByTestId('prayer-remind')).not.toBeChecked();
    expect(screen.queryByTestId('prayer-remind-fajr')).toBeNull();
    await press('prayer-remind');
    expect(phone.asked).toBe(0);
    for (const p of PRAYERS) expect(screen.getByTestId(`prayer-remind-${p}`)).toBeChecked();
    expect(screen.getByText('05:21 AM')).toBeOnTheScreen();
    expect(screen.getByText('Asr, 03:49 PM')).toBeOnTheScreen();
    await press('prayer-remind-asr');
    expect(screen.getByTestId('prayer-remind-asr')).not.toBeChecked();
    expect(screen.getByText('Maghrib, 05:28 PM')).toBeOnTheScreen();
  });
  it('explains before the phone asks; "not now" asks nothing and stays off', async () => {
    phone.shown = false;
    await open();
    await press('prayer-remind');
    expect(screen.getByTestId('ask-notifications')).toBeOnTheScreen();
    expect(phone.asked).toBe(0);
    await press('ask-notifications-no');
    expect(phone.asked).toBe(0);
    expect(screen.getByTestId('prayer-remind')).not.toBeChecked();
  });
  it('a yes, then the second step for on-time reminders', async () => {
    Object.assign(phone, { shown: false, exact: false });
    await open();
    await press('prayer-remind');
    phone.shown = true; // the person's answer
    await press('ask-notifications-go');
    expect(phone.asked).toBe(1);
    expect(screen.getByTestId('prayer-remind')).toBeChecked();
    // The honest part: Android nearly stops the reminders of an app that is not opened for days.
    expect(screen.getByText(/most may stop when you do not open the app/)).toBeOnTheScreen();
    await press('ask-exact-no');
    expect(screen.getByTestId('prayer-remind-late')).toBeOnTheScreen();
    expect(screen.queryByText('On-time reminders are allowed')).toBeNull();
    await press('prayer-remind-late');
    expect(screen.queryByTestId('prayer-remind-late')).toBeNull();
    expect(screen.getByText('On-time reminders are allowed')).toBeOnTheScreen();
  });
  it('a refusal is said, and nothing claims that they work', async () => {
    phone.shown = false;
    await open();
    await press('prayer-remind');
    await press('ask-notifications-go');
    expect(screen.getByTestId('prayer-remind-blocked')).toBeOnTheScreen();
    expect(screen.queryByTestId('prayer-remind-check')).toBeNull();
  });
  it("says when they are turned off in the phone's settings", async () => {
    phone.muted = ['prayer-reminders-2'];
    choosePrayerReminders(true);
    await open();
    expect(screen.getByTestId('prayer-remind-muted')).toBeOnTheScreen();
    expect(screen.queryByTestId('prayer-remind-check')).toBeNull();
  });
  it('without a place it offers to set one', async () => {
    clearPlace();
    choosePrayerReminders(true);
    await open();
    await press('prayer-remind-place');
    expect(mockPush).toHaveBeenCalledWith('/place');
  });
  it('shows a dash where the sun gives no time, and says why', async () => {
    jest.setSystemTime(new Date('2027-06-20T10:00:00Z'));
    savePlace(TROMSO);
    choosePrayerReminders(true);
    await open();
    expect(screen.getAllByText('–')).toHaveLength(3);
    expect(screen.getByTestId('prayer-remind-no-time')).toBeOnTheScreen();
  });
  it('the test reminder waits beside the others and stays when they are set again', async () => {
    choosePrayerReminders(true);
    await open();
    await press('prayer-remind-test');
    const test = phone.waiting.get('test:prayer')!;
    expect(+test.trigger.date - Date.parse(NOW)).toBeGreaterThanOrEqual(10_000);
    expect(+test.trigger.date - Date.parse(NOW)).toBeLessThan(12_000);
    await setReminders('prayer', [], { channelName: 'x' });
    expect(phone.waiting.has('test:prayer')).toBe(true);
  });
  it('leads to the suhoor and iftar reminders', async () => {
    await open();
    await press('prayer-remind-fasting');
    expect(mockPush).toHaveBeenCalledWith('/fasting-settings');
  });
  it('the row that opens it says what is on', async () => {
    await render(<PrayerRemindersRow testID="row" />);
    expect(screen.getByText('Off until you turn them on')).toBeOnTheScreen();
    await act(async () => choosePrayerReminders(true));
    expect(screen.getByText('On for all five salat')).toBeOnTheScreen();
    await act(async () => {
      for (const p of ['fajr', 'dhuhr', 'asr'] as const) choosePrayerReminder(p, false);
    });
    expect(screen.getByText('Maghrib, Isha')).toBeOnTheScreen();
    await press('row');
    expect(mockPush).toHaveBeenCalledWith('/prayer-reminders');
  });
});
