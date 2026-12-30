import { calcPrayerTimesForDay, loadZoneLookup } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { answerMonth, chooseHijri, resetHijriSyncForTests } from '@/features/hijri/store';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import { DayReminders } from '@/features/notifications/hooks/useDayReminderSync';
import { chooseDayReminder, resetRemindersForTests } from '@/features/notifications/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// Reminders for Mondays and Thursdays, the odd nights and Eid, in London (nobody enters its announcements). Umm al-Qura:
// 1 Ramadan 1448 is 2027-02-08, 1 Shawwāl 2027-03-09, 1 Dhul Hijjah 2027-05-07.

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
const times = (day: string) => calcPrayerTimesForDay(LONDON.latitude, LONDON.longitude, day);
const HOUR = 3_600_000;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const ids = () => [...phone.waiting.keys()].sort();
const of = (id: string) => phone.waiting.get(`days:${id}`)!;
const start = async (iso: string) => {
  jest.setSystemTime(new Date(iso));
  const view = await render(<DayReminders />);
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
  mockRequest.mockClear();
  setLang('en');
  savePlace(LONDON);
  prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
  prefStore.setString(PREF_KEYS.moonSighting, '[]');
});
afterEach(() => {
  chooseHijri(null);
  for (const k of [PREF_KEYS.hijriCountry, PREF_KEYS.moonSighting, PREF_KEYS.hijriAnswers])
    prefStore.remove(k);
  resetRemindersForTests();
  resetHijriSyncForTests();
  clearPlace();
  jest.useRealTimers();
});

it('nothing waits until one is turned on, and turning it off takes its reminders away', async () => {
  await start('2026-12-30T12:00:00Z');
  expect(ids()).toEqual([]);
  await act(async () => chooseDayReminder('monThu', true));
  await settle();
  expect(ids().length).toBeGreaterThan(0);
  await act(async () => chooseDayReminder('monThu', false));
  await settle();
  expect(ids()).toEqual([]);
  expect(mockRequest).not.toHaveBeenCalled();
});

describe('Mondays and Thursdays', () => {
  it('an hour after Maghrib on the evening before, for two weeks', async () => {
    chooseDayReminder('monThu', true);
    await start('2026-12-30T12:00:00Z');
    expect(ids()).toEqual(
      ['2026-12-31', '2027-01-04', '2027-01-07', '2027-01-11'].map((d) => `days:${d}-fast`)
    );
    const monday = of('2027-01-04-fast');
    expect(+monday.trigger.date).toBe(+times('2027-01-03').maghrib + HOUR);
    expect(monday.trigger.channelId).toBe('day-reminders-2');
    expect(monday.content).toMatchObject({
      title: 'Tomorrow is Monday',
      body: 'A sunnah fast, if you wish.',
    });
    expect(of('2026-12-31-fast').content.title).toBe('Tomorrow is Thursday');
  });
  it('once this evening has passed, tomorrow is left out', async () => {
    chooseDayReminder('monThu', true);
    await start('2026-12-30T21:00:00Z');
    expect(ids()).not.toContain('days:2026-12-31-fast');
  });
  it('none in Ramadan, nor on a day that is or may be Eid', async () => {
    chooseDayReminder('monThu', true);
    await start('2027-02-07T12:00:00Z');
    expect(ids()).toEqual([]);
  });
  it('none on Eid al-Adha and the days after it', async () => {
    chooseDayReminder('monThu', true);
    await start('2027-05-12T12:00:00Z');
    // Eid is Sunday 16 May; Monday 17 is a day of Tashriq.
    expect(ids()).not.toContain('days:2027-05-17-fast');
    expect(ids()).toContain('days:2027-05-24-fast');
  });
});

describe('the odd nights', () => {
  it('each on the evening before its date: 21, 23, 25, 27 and 29', async () => {
    chooseDayReminder('oddNights', true);
    await start('2027-02-25T12:00:00Z');
    const dates = ['2027-02-28', '2027-03-02', '2027-03-04', '2027-03-06', '2027-03-08'];
    expect(ids()).toEqual(dates.map((d) => `days:${d}-night`));
    expect(+of('2027-02-28-night').trigger.date).toBe(+times('2027-02-27').maghrib + HOUR);
    expect(dates.map((d) => of(`${d}-night`).content.title.match(/night (\d+)/)?.[1])).toEqual([
      '21',
      '23',
      '25',
      '27',
      '29',
    ]);
  });
  it("follow the person's own day adjustment", async () => {
    chooseHijri(-1);
    chooseDayReminder('oddNights', true);
    await start('2027-02-25T12:00:00Z');
    expect(ids()[0]).toBe('days:2027-03-01-night');
  });
  it('none outside Ramadan', async () => {
    chooseDayReminder('oddNights', true);
    await start('2027-01-05T12:00:00Z');
    expect(ids()).toEqual([]);
  });
});

describe('Eid', () => {
  it('al-Fitr not announced: that evening it only may be Eid, and no morning is called Eid', async () => {
    chooseDayReminder('eid', true);
    await start('2027-03-05T12:00:00Z');
    expect(ids()).toEqual(['days:2027-03-09-eve']);
    expect(+of('2027-03-09-eve').trigger.date).toBe(+times('2027-03-08').maghrib + HOUR);
    expect(of('2027-03-09-eve').content).toMatchObject({
      title: 'Eid may be tomorrow',
      body: 'Follow your local moon announcement.',
    });
  });
  it('al-Fitr answered by the person: that evening and the morning of that day', async () => {
    chooseDayReminder('eid', true);
    await start('2027-03-08T12:00:00Z');
    await act(async () => void answerMonth({ year: 1448, month: 10 }, '2027-03-09'));
    await settle();
    expect(ids()).toEqual(['days:2027-03-09-eid', 'days:2027-03-09-eve']);
    expect(of('2027-03-09-eve').content.title).toBe('Eid al-Fitr is tomorrow');
    expect(of('2027-03-09-eid').content.title).toBe('Eid Mubarak! Today is Eid al-Fitr');
    expect(+of('2027-03-09-eid').trigger.date).toBe(+times('2027-03-09').fajr + 20 * 60_000);
  });
  it('al-Adha by a calculated date only: it may be Eid, and no morning is called Eid', async () => {
    chooseDayReminder('eid', true);
    await start('2027-05-12T12:00:00Z');
    expect(ids()).toEqual(['days:2027-05-16-eve']);
    expect(of('2027-05-16-eve').content.title).toBe('Eid may be tomorrow');
  });
  it('al-Adha of a month the person answered for, and not the days of Tashriq', async () => {
    chooseDayReminder('eid', true);
    await start('2027-05-12T12:00:00Z');
    await act(async () => void answerMonth({ year: 1448, month: 12 }, '2027-05-07'));
    await settle();
    expect(ids()).toEqual(['days:2027-05-16-eid', 'days:2027-05-16-eve']);
    expect(of('2027-05-16-eve').content.title).toBe('Eid al-Adha is tomorrow');
  });
});

it('without a place there are none, and in Bangla the words are Bangla', async () => {
  chooseDayReminder('monThu', true);
  setLang('bn');
  await start('2026-12-30T12:00:00Z');
  expect(of('2027-01-04-fast').content.title).toBe('আগামীকাল সোমবার');
  await act(async () => clearPlace());
  await settle();
  expect(ids()).toEqual([]);
});

it('turning one on in the settings asks the phone for its permission', async () => {
  Object.assign(phone, { shown: false, canAskAgain: true });
  await render(<FastingReminderSettings />);
  await settle();
  expect(phone.asked).toBe(0);
  await fireEvent.press(screen.getByTestId('remind-eid'));
  await settle();
  expect(phone.asked).toBe(1);
  expect(prefStore.getString(PREF_KEYS.notifEid)).toBe('1');
});
