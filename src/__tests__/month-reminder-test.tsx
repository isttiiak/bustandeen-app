import { calcPrayerTimesForDay, loadZoneLookup } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import {
  answerMonth,
  chooseEveryMonth,
  chooseHijri,
  closeQuestion,
  resetHijriSyncForTests,
  settleDifference,
} from '@/features/hijri/store';
import { MonthReminders } from '@/features/notifications/hooks/useMonthReminderSync';
import { chooseMonthReminder, resetRemindersForTests } from '@/features/notifications/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { setReminders } from '@/platform/reminders';

// The evening reminder to say when a month began, in London (nobody enters its announcements). Umm al-Qura: 1 Shaʿbān
// 1448 is 2027-01-09, 1 Ramadan 2027-02-08, Eid al-Fitr 2027-03-09, 1 Dhul Hijjah 2027-05-07.

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/auth/store', () => ({
  useAuth: () => ({ status: 'signed_out' }),
  authStore: () => ({ get: () => ({ status: 'signed_out' }), subscribe: () => () => true }),
}));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({ api: { request: (...a: unknown[]) => mockRequest(...a) } }));

interface Waiting {
  identifier: string;
  content: { title: string; body?: string };
  trigger: { date: Date; channelId: string };
}
const { __phone: phone } = jest.requireMock('expo-notifications') as {
  __phone: {
    waiting: Map<string, Waiting>;
    shown: boolean;
    canAskAgain: boolean;
    asked: number;
  };
};

const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
const maghrib = (day: string) =>
  +calcPrayerTimesForDay(LONDON.latitude, LONDON.longitude, day).maghrib;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const at = (iso: string) => jest.setSystemTime(new Date(iso));
const ids = () => [...phone.waiting.keys()].sort();
const of = (month: string) => phone.waiting.get(`month:${month}`);
const start = async (iso: string) => {
  at(iso);
  const view = await render(<MonthReminders />);
  await settle();
  return view;
};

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
  Object.assign(phone, { shown: true, canAskAgain: true, asked: 0 });
  phone.waiting.clear();
  mockPush.mockClear();
  mockRequest.mockClear();
  setLang('en');
  savePlace(LONDON);
  prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
  prefStore.setString(PREF_KEYS.moonSighting, '[]');
});
afterEach(() => {
  chooseHijri(null);
  for (const k of [
    PREF_KEYS.hijriCountry,
    PREF_KEYS.moonSighting,
    PREF_KEYS.hijriAskClosed,
    PREF_KEYS.hijriEveryMonth,
  ])
    prefStore.remove(k);
  resetRemindersForTests();
  resetHijriSyncForTests();
  clearPlace();
  jest.useRealTimers();
});

describe('the waiting reminders', () => {
  it('none until it is turned on; then an hour after Maghrib, before the first likely date', async () => {
    await start('2027-01-20T12:00:00Z');
    expect(ids()).toEqual([]);
    await act(async () => chooseMonthReminder(true));
    await settle();
    expect(ids()).toEqual(['month:1448-10', 'month:1448-9']);
    const ramadan = of('1448-9')!;
    expect(+ramadan.trigger.date).toBe(maghrib('2027-02-07') + 3_600_000);
    expect(ramadan.trigger.channelId).toBe('month-reminders-2');
    expect(ramadan.content).toMatchObject({
      title: 'When is the first fast of Ramadan where you are?',
      body: 'When you know, tell the app. Your dates follow your answer.',
    });
    await act(async () => chooseMonthReminder(false));
    await settle();
    expect(ids()).toEqual([]);
    expect(mockRequest).not.toHaveBeenCalled();
  });
  it('the other months only when chosen', async () => {
    chooseMonthReminder(true);
    await start('2027-01-05T12:00:00Z');
    expect(of('1448-8')).toBeUndefined();
    await act(async () => chooseEveryMonth(true));
    await settle();
    expect(+of('1448-8')!.trigger.date).toBe(maghrib('2027-01-08') + 3_600_000);
    expect(of('1448-8')!.content.title).toBe("When does Sha'bān begin where you are?");
  });
  it('an answer takes its month away, and sets the question for Eid to the evening of the 29th fast', async () => {
    chooseMonthReminder(true);
    await start('2027-02-07T17:30:00Z'); // after Maghrib, before the reminder
    expect(of('1448-9')).toBeDefined();
    await act(async () => answerMonth({ year: 1448, month: 9 }, '2027-02-09'));
    await settle();
    expect(of('1448-9')).toBeUndefined();
    expect(+of('1448-10')!.trigger.date).toBe(maghrib('2027-03-09') + 3_600_000);
    expect(of('1448-10')!.content.title).toBe('Is Eid tomorrow where you are?');
  });
  it('none for a month whose card was closed, nor once its time is over', async () => {
    chooseMonthReminder(true);
    const { unmount } = await start('2027-02-07T17:30:00Z');
    await act(async () => closeQuestion({ year: 1448, month: 9 }));
    await settle();
    expect(of('1448-9')).toBeUndefined();
    await unmount();
    prefStore.remove(PREF_KEYS.hijriAskClosed);
    await start('2027-02-07T19:00:00Z');
    expect(of('1448-9')).toBeUndefined();
  });
  it('none while Home shows two dates to choose between, until the person has chosen', async () => {
    chooseMonthReminder(true);
    answerMonth({ year: 1448, month: 9 }, '2027-02-08');
    const record = { id: 'r', country: 'GB', hijriYear: 1448, hijriMonth: 9 };
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ ...record, startDate: '2027-02-09' }])
    );
    await start('2027-02-20T12:00:00Z');
    expect(of('1448-10')).toBeUndefined();
    await act(async () =>
      settleDifference(
        {
          month: { year: 1448, month: 9 },
          announced: '2027-02-09',
          own: { month: { year: 1448, month: 9 }, start: '2027-02-08' },
          others: [],
        },
        false
      )
    );
    await settle();
    expect(+of('1448-10')!.trigger.date).toBe(maghrib('2027-03-08') + 3_600_000);
  });
  it('none in Bangladesh, without a place, or before the announcements were read once', async () => {
    chooseMonthReminder(true);
    const { unmount } = await start('2027-01-20T12:00:00Z');
    expect(ids()).toHaveLength(2);
    await act(async () => clearPlace());
    await settle();
    expect(ids()).toEqual([]);
    await unmount();
    savePlace(LONDON);
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    const bd = await start('2027-01-20T12:00:00Z');
    expect(ids()).toEqual([]);
    await bd.unmount();
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.remove(PREF_KEYS.moonSighting);
    await start('2027-01-20T12:00:00Z');
    expect(ids()).toEqual([]);
  });
  it('leaves the fasting reminders alone, and they leave it alone', async () => {
    chooseMonthReminder(true);
    await start('2027-01-20T12:00:00Z');
    const fast = { id: '2027-01-21-iftar', fireAt: new Date('2027-01-21T16:30:00Z'), title: 'x' };
    await setReminders('fasting', [fast], { channelName: 'Reminders' });
    expect(ids()).toEqual(['fasting:2027-01-21-iftar', 'month:1448-10', 'month:1448-9']);
    await act(async () => chooseMonthReminder(false));
    await settle();
    expect(ids()).toEqual(['fasting:2027-01-21-iftar']);
    await act(async () => chooseMonthReminder(true));
    await settle();
    await setReminders('fasting', [], { channelName: 'Reminders' });
    expect(ids()).toEqual(['month:1448-10', 'month:1448-9']);
  });
  it('writes in Bangla when the app is in Bangla', async () => {
    chooseMonthReminder(true);
    chooseEveryMonth(true);
    setLang('bn');
    await start('2027-01-05T12:00:00Z');
    expect(of('1448-8')!.content).toMatchObject({
      title: "আপনার এলাকায় শা'বান মাস কবে শুরু?",
      body: 'জানার পর অ্যাপে জানান। আপনার উত্তর অনুযায়ী তারিখ চলবে।',
    });
  });
});

describe('the switches in the date setting', () => {
  const settings = async (onLeave?: () => void) => {
    at('2027-01-12T12:00:00Z');
    await render(<HijriDateSetting onLeave={onLeave} />);
    await settle();
  };
  const press = async (id: string) => {
    await fireEvent.press(screen.getByTestId(id));
    await settle();
  };
  it('are off at first, and every month adds the month that has begun', async () => {
    await settings();
    expect(screen.getByTestId('hijri-every-month')).not.toBeChecked();
    expect(screen.getByTestId('remind-month')).not.toBeChecked();
    await press('hijri-every-month');
    expect(screen.getByTestId('hijri-every-month')).toBeChecked();
    await press('hijri-answers');
    expect(screen.getByTestId('hijri-answer-8')).toHaveTextContent(/Sha'bān\s*Not answered/);
  });
  it('are not there for Bangladesh', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    await settings();
    expect(screen.queryByTestId('hijri-every-month')).toBeNull();
    expect(screen.queryByTestId('remind-month')).toBeNull();
  });
  it('the phone is asked when the reminder is turned on; a refusal is said', async () => {
    phone.shown = false;
    await settings();
    expect(phone.asked).toBe(0);
    await press('remind-month');
    expect(phone.asked).toBe(1);
    expect(screen.getByTestId('remind-month-blocked')).toBeOnTheScreen();
  });
  it('without a place it offers to set one, and closes the sheet first', async () => {
    clearPlace();
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    const onLeave = jest.fn();
    await settings(onLeave);
    await press('remind-month');
    await press('remind-month-place');
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/place');
  });
});
