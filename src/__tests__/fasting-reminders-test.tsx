import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { calcPrayerTimesForDay, loadZoneLookup } from '@bustandeen/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { fastingWrites, resetFastingWritesForTests } from '@/features/fasting/store';
import type { FastingLog } from '@/features/fasting/types';
import { chooseHijri } from '@/features/hijri/store';
import { applyServerProfile } from '@/features/auth/profile';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import { FastingReminders } from '@/features/notifications/hooks/useFastingReminderSync';
import {
  isReminderOff,
  planFastingReminders,
  suhoorLead,
} from '@/features/notifications/logic/fastingReminders';
import {
  chooseIftarReminder,
  chooseSuhoorReminders,
  resetRemindersForTests,
} from '@/features/notifications/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { queryClient, setCacheOwner } from '@/lib/query';
import { setReminders } from '@/platform/reminders';
import { resetAppOutboxForTests } from '@/sync/appOutbox';

// P7-10: suhoor and iftar reminders. Ramadan 1448 by Umm al-Qura is 2027-02-08 to 2027-03-08; with Bangladesh's
// records below, 2027-02-09 to 2027-03-10.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockIds).padStart(12, '0')}`,
}));
jest.mock('@/db/runner', () => ({
  openSqlRunner: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    return helpers.runner(await helpers.openMigrated());
  },
}));
const mockAuth: { status: string; verified: boolean; user: { uid: string } | null } = {
  status: 'signed_in',
  verified: true,
  user: { uid: 'u1' },
};
jest.mock('@/features/auth/store', () => ({
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api/errors'),
  api: { request: jest.fn() },
}));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

interface Waiting {
  identifier: string;
  content: { title: string; body?: string };
  trigger: { date: Date };
}
const { __phone: phone } = jest.requireMock('expo-notifications') as {
  __phone: {
    waiting: Map<string, Waiting>;
    shown: boolean;
    canAskAgain: boolean;
    exact: boolean;
    asked: number;
  };
};

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
const dhaka = (day: string, h: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + (h - 6) * 3_600_000);
const timesOf = (day: string, p = DHAKA) => calcPrayerTimesForDay(p.latitude, p.longitude, day);
const log = (date: string, status: FastingLog['status']): FastingLog => ({
  date,
  category: 'voluntary',
  voluntaryKind: 'mon_thu',
  status,
});
const record = (month: number, startDate: string) => ({
  id: `bd-${month}`,
  country: 'BD',
  hijriYear: 1448,
  hijriMonth: month,
  startDate,
  effectiveFrom: '2027-01-01',
});

let logs: FastingLog[] = [];
let down = false;
const ids = () => [...phone.waiting.keys()].map((k) => k.replace('fasting:', '')).sort();
const waiting = (id: string) => phone.waiting.get(`fasting:${id}`);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const at = (d: Date) => jest.setSystemTime(d);
const app = (ui = <FastingReminders />) => (
  <QueryClientProvider client={queryClient()}>{ui}</QueryClientProvider>
);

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
  Object.assign(phone, { shown: true, canAskAgain: true, exact: true, asked: 0 });
  phone.waiting.clear();
  logs = [];
  down = false;
  Object.assign(mockAuth, { status: 'signed_in', user: { uid: 'u1' } });
  setCacheOwner('u1');
  api.request.mockImplementation(async (path: string) => {
    if (down) throw new ApiError({ kind: 'network' });
    return path === '/fasting/history' ? { logs } : {};
  });
  setLang('en');
  mockPush.mockClear();
  prefStore.remove(PREF_KEYS.moonSighting);
  prefStore.remove(PREF_KEYS.hijriCountry);
  chooseHijri(null);
  resetRemindersForTests();
  savePlace(DHAKA);
});
afterEach(() => {
  queryClient().clear();
  resetFastingWritesForTests();
  resetAppOutboxForTests();
  clearPlace();
  jest.useRealTimers();
});

describe('the plan', () => {
  const plan = (over: Partial<Parameters<typeof planFastingReminders>[0]> = {}) =>
    planFastingReminders({
      now: dhaka('2027-02-10', 0),
      today: '2027-02-10',
      settings: { suhoor: [30], iftar: true },
      exact: true,
      logs: [],
      factsOf: (day) => ({ level: 'normal', times: timesOf(day) }),
      ...over,
    });

  it('sets suhoor 30 minutes before its end and iftar at Maghrib of a Ramadan day in Dhaka', () => {
    const [suhoor, iftar] = plan({
      factsOf: (day) => ({
        level: day === '2027-02-10' ? ('ramadan' as const) : ('normal' as const),
        times: timesOf(day),
      }),
    });
    const { sehri, maghrib } = timesOf('2027-02-10');
    expect(+suhoor!.fireAt).toBe(+sehri - 30 * 60_000);
    expect(+suhoor!.at).toBe(+sehri);
    expect(+iftar!.fireAt).toBe(+maghrib);
  });

  it('plans nothing outside Ramadan without a logged fast, and both for an intended one', () => {
    expect(plan()).toEqual([]);
    expect(plan({ logs: [log('2027-02-11', 'intended')] }).map((r) => r.id)).toEqual([
      '2027-02-11-suhoor30',
      '2027-02-11-iftar',
    ]);
  });

  it('leaves out a broken fast, a time already gone and a place with no times', () => {
    const ramadan = (day: string) => ({
      level: day === '2027-02-10' ? ('ramadan' as const) : ('normal' as const),
      times: timesOf(day),
    });
    expect(plan({ factsOf: ramadan, logs: [log('2027-02-10', 'broken')] })).toEqual([]);
    expect(plan({ factsOf: ramadan, now: dhaka('2027-02-10', 12) }).map((r) => r.kind)).toEqual([
      'iftar',
    ]);
    expect(plan({ factsOf: () => ({ level: 'ramadan', times: null }) })).toEqual([]);
  });

  it('plans nothing for a fast on a day that turned out to be ḥarām', () => {
    const haram = (day: string) => ({ level: 'haram' as const, times: timesOf(day) });
    expect(plan({ factsOf: haram, logs: [log('2027-02-11', 'intended')] })).toEqual([]);
  });

  it('knows a waiting reminder that is wrong without the server: turned off, ḥarām, removed or broken here', () => {
    const both = { suhoor: [30 as const], iftar: true };
    const none = new Map<string, 'removed' | 'broken'>();
    const gone = new Map([['2027-02-11', 'removed' as const]]);
    const broken = new Map([['2027-02-11', 'broken' as const]]);
    const id = '2027-02-11-iftar';
    expect(isReminderOff(id, both, () => 'normal', none)).toBe(false);
    expect(isReminderOff(id, { ...both, iftar: false }, () => 'normal', none)).toBe(true);
    expect(
      isReminderOff('2027-02-11-suhoor30', { ...both, suhoor: [] }, () => 'normal', none)
    ).toBe(true);
    expect(isReminderOff(id, both, () => 'haram', none)).toBe(true);
    expect(isReminderOff(id, both, () => 'normal', gone)).toBe(true);
    // A Ramadan day whose log was removed is still a day to fast, and the possible 30th may be one.
    expect(isReminderOff(id, both, () => 'ramadan', gone)).toBe(false);
    expect(isReminderOff(id, both, () => 'thirtieth', gone)).toBe(false);
    expect(isReminderOff(id, both, () => 'thirtieth', broken)).toBe(true);
    expect(isReminderOff(id, both, () => 'maybeEid', none)).toBe(true);
    expect(isReminderOff(id, both, () => 'ramadan', broken)).toBe(true);
  });

  it('keeps a waiting "if" reminder when the server cannot be read, unless the fast was broken here', () => {
    const off = (changed: 'removed' | 'broken') =>
      isReminderOff(
        '2027-03-08-suhoor30',
        { suhoor: [30], iftar: true },
        () => 'fastOrEid',
        new Map([['2027-03-08', changed]])
      );
    expect(off('removed')).toBe(false);
    expect(off('broken')).toBe(true);
  });

  it('without exact alarms sets suhoor at least 90 minutes before (D43)', () => {
    expect(suhoorLead(30, true)).toBe(30);
    expect(suhoorLead(30, false)).toBe(90);
    const [suhoor] = plan({ exact: false, logs: [log('2027-02-11', 'intended')] });
    expect(+suhoor!.fireAt).toBe(+timesOf('2027-02-11').sehri - 90 * 60_000);
  });
});

describe('several suhoor reminders (owner, 2026-12-30)', () => {
  const night = dhaka('2027-02-10', 0);
  const plan = (suhoor: (15 | 30 | 45 | 60)[], exact = true, now = night) =>
    planFastingReminders({
      now,
      today: '2027-02-10',
      settings: { suhoor, iftar: false },
      exact,
      logs: [log('2027-02-10', 'intended')],
      factsOf: (day) => ({ level: 'normal', times: timesOf(day) }),
    });
  const before = (r: { fireAt: Date; at: Date }) => (+r.at - +r.fireAt) / 60_000;

  it('each comes at its own time before the end, the earliest first, under its own name', () => {
    expect(plan([15, 30, 60]).map((r) => [r.id, before(r)])).toEqual([
      ['2027-02-10-suhoor60', 60],
      ['2027-02-10-suhoor30', 30],
      ['2027-02-10-suhoor15', 15],
    ]);
  });
  it('a fast logged after the first one still gets the later ones', () => {
    const { sehri } = timesOf('2027-02-10');
    expect(plan([15, 60], true, new Date(+sehri - 40 * 60_000)).map(before)).toEqual([15]);
  });
  it('without exact alarms they fall together to one', () => {
    expect(plan([15, 30, 60], false).map((r) => [r.id, before(r)])).toEqual([
      ['2027-02-10-suhoor90', 90],
    ]);
  });
  it('one that is no longer chosen is known to be wrong without the server', () => {
    const off = (id: string) =>
      isReminderOff(id, { suhoor: [30], iftar: true }, () => 'normal', new Map());
    expect(off('2027-02-11-suhoor30')).toBe(false);
    expect(off('2027-02-11-suhoor60')).toBe(true);
    // From a version with one reminder: set again under its new name.
    expect(off('2027-02-11-suhoor')).toBe(true);
  });
});

describe('on the phone', () => {
  it('uses an alarm-clock alarm for suhoor and iftar, which no phone holds back', async () => {
    at(dhaka('2027-02-20', 12));
    chooseSuhoorReminders([15]);
    chooseIftarReminder(true);
    await render(app());
    await settle();
    expect(waiting('2027-02-21-suhoor15')?.trigger).toMatchObject({ delivery: 'alarmClock' });
    expect(waiting('2027-02-21-iftar')?.trigger).toMatchObject({ delivery: 'alarmClock' });
  });
  it('each kind is a group of its own, or Android silences one that comes while the other is shown', async () => {
    at(dhaka('2027-02-20', 12));
    chooseIftarReminder(true);
    await render(app());
    await settle();
    await setReminders(
      'prayer',
      [{ id: '2027-02-20-isha', fireAt: dhaka('2027-02-20', 19), title: 'Isha' }],
      { channelName: 'Salat' }
    );
    const groupOf = (id: string) =>
      (phone.waiting.get(id)?.content as { threadIdentifier?: string }).threadIdentifier;
    const [fasting, prayer] = ['fasting:2027-02-21-iftar', 'prayer:2027-02-20-isha'].map(groupOf);
    expect(fasting).toBeTruthy();
    expect(prayer).toBeTruthy();
    expect(fasting).not.toBe(prayer);
  });
  it('a phone from before several could be chosen keeps its one, under the new name', async () => {
    at(dhaka('2026-12-20', 12));
    prefStore.setString(PREF_KEYS.notifSuhoor, '30');
    logs = [log('2026-12-21', 'intended')];
    phone.waiting.set('fasting:2026-12-21-suhoor', {
      identifier: 'fasting:2026-12-21-suhoor',
      content: { title: 'old' },
      trigger: { date: dhaka('2026-12-21', 4) },
    });
    await render(app());
    await settle();
    expect(ids()).toEqual(['2026-12-21-suhoor30']);
  });

  it('sets nothing until one is turned on, and takes all away when turned off', async () => {
    at(dhaka('2027-02-20', 12));
    await render(app());
    await settle();
    expect(ids()).toEqual([]);
    await act(async () => chooseIftarReminder(true));
    await settle();
    expect(ids()).toHaveLength(14);
    expect(waiting('2027-02-20-iftar')?.content.title).toMatch(/^Iftar: Maghrib at 05:59 PM$/);
    await act(async () => chooseIftarReminder(false));
    await settle();
    expect(ids()).toEqual([]);
  });

  it('follows the logged fasts, and never Eid (1 Shawwal)', async () => {
    at(dhaka('2027-03-08', 20));
    chooseSuhoorReminders([30]);
    chooseIftarReminder(true);
    logs = [log('2027-03-10', 'intended')];
    prefStore.setString(PREF_KEYS.hijriCountry, 'SA');
    chooseHijri(0);
    // 9 March may be the 30th by this calendar, so 10 March may be Eid: the fast logged on it brings no reminder.
    const day30 = ['2027-03-09-iftar', '2027-03-09-suhoor30'];
    const { unmount } = await render(app());
    await settle();
    expect(ids()).toEqual(day30);
    expect(waiting('2027-03-09-suhoor30')?.content.title).toMatch(/^If Ramadan has 30 days/);
    await unmount();
    logs = [log('2027-03-11', 'intended')];
    queryClient().clear();
    await render(app());
    await settle();
    expect(ids()).toEqual([...day30, '2027-03-11-iftar', '2027-03-11-suhoor30']);
  });

  it('day 30: conditional by the forecast, plain once Bangladesh announces Shawwal for 11 March', async () => {
    at(dhaka('2027-03-09', 20));
    chooseSuhoorReminders([30]);
    chooseIftarReminder(true);
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([record(9, '2027-02-09')]));
    const { unmount } = await render(app());
    await settle();
    expect(ids()).toEqual(['2027-03-10-iftar', '2027-03-10-suhoor30']);
    expect(waiting('2027-03-10-suhoor30')?.content).toMatchObject({
      title: 'If Ramadan has 30 days, suhoor ends at 04:55 AM',
      body: 'Today may be Eid instead. Check the moon announcement first.',
    });
    expect(waiting('2027-03-10-iftar')?.content.title).toBe(
      'If today is the 30th fast, iftar: Maghrib at 06:08 PM'
    );
    await unmount();
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([record(9, '2027-02-09'), record(10, '2027-03-11')])
    );
    await render(app());
    await settle();
    expect(ids()).toEqual(['2027-03-10-iftar', '2027-03-10-suhoor30']);
    expect(waiting('2027-03-10-suhoor30')?.content.title).toBe('Suhoor ends at 04:55 AM');
    expect(waiting('2027-03-10-suhoor30')?.content.body).toBeUndefined();
    expect(waiting('2027-03-10-iftar')?.content.title).toBe('Iftar: Maghrib at 06:08 PM');
  });

  it('day 30: a phone last opened on 8 March still has both, and Eid announced for 10 March takes them away', async () => {
    at(dhaka('2027-03-08', 20));
    setLang('bn');
    chooseSuhoorReminders([30]);
    chooseIftarReminder(true);
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([record(9, '2027-02-09')]));
    const { unmount } = await render(app());
    await settle();
    const day29 = ['2027-03-09-iftar', '2027-03-09-suhoor30'];
    expect(ids()).toEqual([...day29, '2027-03-10-iftar', '2027-03-10-suhoor30']);
    expect(waiting('2027-03-09-suhoor30')?.content.title).toMatch(/^সাহরির শেষ সময়/);
    expect(waiting('2027-03-10-suhoor30')?.content.title).toMatch(/^রমজান ৩০ দিনের হলে/);
    expect(waiting('2027-03-10-suhoor30')?.content.body).toMatch(/^আজ ঈদও হতে পারে/);
    expect(waiting('2027-03-10-iftar')?.content.title).toMatch(/^আজ ৩০তম রোজা হলে/);
    await unmount();
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([record(9, '2027-02-09'), record(10, '2027-03-10')])
    );
    await render(app());
    await settle();
    expect(ids()).toEqual(day29);
  });

  it('the 29th fast says "if" while Ramadan may have begun a day before Umm al-Qura, and is plain once it is known', async () => {
    at(dhaka('2027-03-07', 20));
    chooseSuhoorReminders([30]);
    chooseIftarReminder(true);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    const { unmount } = await render(app());
    await settle();
    expect(waiting('2027-03-08-suhoor30')?.content).toMatchObject({
      title: 'If today is a fast, suhoor ends at 04:56 AM',
      body: 'Today may be Eid instead. Check the moon announcement first.',
    });
    expect(waiting('2027-03-08-iftar')?.content.title).toBe(
      'If today is a fast, iftar: Maghrib at 06:07 PM'
    );
    expect(waiting('2027-03-09-suhoor30')?.content.title).toMatch(/^If Ramadan has 30 days/);
    await act(async () => setLang('bn'));
    await settle();
    expect(waiting('2027-03-08-suhoor30')?.content.title).toMatch(/^আজ রোজা হলে সাহরির শেষ সময়/);
    expect(waiting('2027-03-08-iftar')?.content.title).toMatch(/^আজ রোজা হলে ইফতার/);
    await unmount();
    setLang('en');
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ ...record(9, '2027-02-08'), country: 'GB' }])
    );
    await render(app());
    await settle();
    expect(waiting('2027-03-08-suhoor30')?.content.title).toBe('Suhoor ends at 04:56 AM');
    expect(waiting('2027-03-08-suhoor30')?.content.body).toBeUndefined();
  });

  it('the 29th fast says "if" also for a person who answered for the month before only', async () => {
    at(dhaka('2027-03-07', 20));
    chooseSuhoorReminders([30]);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    // Shaʿbān on Umm al-Qura's date: Ramadan may begin on 7 or 8 February.
    prefStore.setString(
      PREF_KEYS.hijriAnswers,
      JSON.stringify([{ country: 'GB', year: 1448, month: 8, start: '2027-01-09' }])
    );
    const { unmount } = await render(app());
    await settle();
    expect(waiting('2027-03-08-suhoor30')?.content.title).toMatch(/^If today is a fast/);
    await unmount();
    // Eid announced for that day, against an answer for Ramadan: still none until they choose.
    prefStore.setString(
      PREF_KEYS.hijriAnswers,
      JSON.stringify([{ country: 'GB', year: 1448, month: 9, start: '2027-02-08' }])
    );
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ ...record(10, '2027-03-08'), country: 'GB' }])
    );
    await render(app());
    await settle();
    expect(ids()).not.toContain('2027-03-08-suhoor30');
    prefStore.remove(PREF_KEYS.hijriAnswers);
  });

  it('none on Arafah while it may be Eid, even for a logged fast, and both once Dhul Hijjah is known', async () => {
    at(dhaka('2027-05-14', 20));
    chooseSuhoorReminders([30]);
    chooseIftarReminder(true);
    logs = [log('2027-05-15', 'intended')];
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    const { unmount } = await render(app());
    await settle();
    expect(ids()).toEqual([]);
    await unmount();
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ ...record(12, '2027-05-07'), country: 'GB' }])
    );
    await render(app());
    await settle();
    expect(ids()).toEqual(['2027-05-15-iftar', '2027-05-15-suhoor30']);
  });

  it('an Eid announced beside an answer that says otherwise: silent until the person chooses', async () => {
    at(dhaka('2027-03-08', 20));
    chooseSuhoorReminders([30]);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(
      PREF_KEYS.hijriAnswers,
      JSON.stringify([{ country: 'GB', year: 1448, month: 9, start: '2027-02-09' }])
    );
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    const { unmount } = await render(app());
    await settle();
    // By the answer: the 29th fast, then a possible 30th.
    expect(ids()).toEqual(['2027-03-09-suhoor30', '2027-03-10-suhoor30']);
    await unmount();
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ ...record(10, '2027-03-09'), country: 'GB' }])
    );
    await render(app());
    await settle();
    expect(ids()).not.toContain('2027-03-09-suhoor30');
    prefStore.remove(PREF_KEYS.hijriAnswers);
  });

  it('silent on a day that may be Eid because only an earlier month was answered', async () => {
    at(dhaka('2027-03-08', 20));
    chooseSuhoorReminders([30]);
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    prefStore.setString(
      PREF_KEYS.hijriAnswers,
      JSON.stringify([{ country: 'GB', year: 1448, month: 8, start: '2027-01-10' }])
    );
    await render(app());
    await settle();
    // Shown as the 29th fast, but Ramadan may have begun on 8 February, and Eid be on 9 March.
    expect(ids()).not.toContain('2027-03-09-suhoor30');
    prefStore.remove(PREF_KEYS.hijriAnswers);
  });

  it('moves every waiting reminder when the place changes', async () => {
    at(dhaka('2027-02-20', 1));
    chooseIftarReminder(true);
    await render(app());
    await settle();
    expect(+waiting('2027-02-22-iftar')!.trigger.date).toBe(+timesOf('2027-02-22').maghrib);
    await act(async () => savePlace(LONDON));
    await settle();
    expect(+waiting('2027-02-22-iftar')!.trigger.date).toBe(+timesOf('2027-02-22', LONDON).maghrib);
  });

  it('writes in Bangla when the app is in Bangla', async () => {
    at(dhaka('2027-02-20', 12));
    setLang('bn');
    chooseSuhoorReminders([45]);
    await render(app());
    await settle();
    expect(waiting('2027-02-21-suhoor45')?.content.title).toMatch(/^সাহরির শেষ সময় [০-৯]/);
  });

  it('keeps the reminder of a logged fast when the fasts cannot be read', async () => {
    at(dhaka('2026-12-20', 12));
    chooseIftarReminder(true);
    logs = [log('2026-12-21', 'intended')];
    const { unmount } = await render(app());
    await settle();
    expect(ids()).toEqual(['2026-12-21-iftar']);
    await unmount();
    queryClient().clear();
    down = true;
    await render(app());
    await act(async () => void (await new Promise((r) => setTimeout(r, 1500))));
    expect(ids()).toEqual(['2026-12-21-iftar']);
  });

  it('takes away the reminder of a fast removed offline', async () => {
    at(dhaka('2026-12-20', 12));
    chooseIftarReminder(true);
    logs = [log('2026-12-21', 'intended'), log('2026-12-24', 'intended')];
    const { unmount } = await render(app());
    await settle();
    expect(ids()).toEqual(['2026-12-21-iftar', '2026-12-24-iftar']);
    await unmount();
    queryClient().clear();
    down = true;
    await render(app());
    await act(async () => void (await new Promise((r) => setTimeout(r, 1500))));
    await act(async () => void (await fastingWrites().clearFast('2026-12-21')));
    await settle();
    expect(ids()).toEqual(['2026-12-24-iftar']);
  });

  it('sets one for a fast logged offline, before the fasts were ever read', async () => {
    at(dhaka('2026-12-20', 12));
    chooseIftarReminder(true);
    down = true;
    await render(app());
    await act(async () => void (await new Promise((r) => setTimeout(r, 1500))));
    expect(ids()).toEqual([]);
    await act(
      async () =>
        void (await fastingWrites().logFast({
          date: '2026-12-21',
          category: 'voluntary',
          voluntaryKind: 'mon_thu',
          status: 'intended',
        }))
    );
    await settle();
    expect(ids()).toEqual(['2026-12-21-iftar']);
  });

  it('gives a guest the Ramadan days, and asks the server nothing', async () => {
    at(dhaka('2027-02-20', 12));
    Object.assign(mockAuth, { status: 'guest', user: null });
    setCacheOwner(null);
    api.request.mockClear();
    chooseIftarReminder(true);
    await render(app());
    await settle();
    expect(ids()).toHaveLength(14);
    expect(api.request).not.toHaveBeenCalledWith('/fasting/history', expect.anything());
  });
});

describe('the settings', () => {
  const open = async () => {
    await render(app(<FastingReminderSettings onLeave={() => {}} />));
    await settle();
  };

  it('asks for the permission only when one is turned on, and says when it is refused', async () => {
    Object.assign(phone, { shown: false, canAskAgain: false });
    await open();
    expect(phone.asked).toBe(0);
    expect(screen.queryByTestId('remind-blocked')).toBeNull();
    await fireEvent.press(screen.getByTestId('remind-suhoor-30'));
    await settle();
    expect(phone.asked).toBe(1);
    expect(screen.getByTestId('remind-blocked')).toBeTruthy();
  });

  it('takes up to three suhoor reminders, and Off clears them', async () => {
    await open();
    const box = (m: number) =>
      screen.getByTestId(`remind-suhoor-${m}`).props.accessibilityState as {
        checked: boolean;
        disabled: boolean;
      };
    for (const m of [15, 30, 60]) await fireEvent.press(screen.getByTestId(`remind-suhoor-${m}`));
    expect([15, 30, 45, 60].map((m) => box(m).checked)).toEqual([true, true, false, true]);
    expect(box(45).disabled).toBe(true);
    expect(prefStore.getString(PREF_KEYS.notifSuhoor)).toBe('15,30,60');
    await fireEvent.press(screen.getByTestId('remind-suhoor-30'));
    expect([box(30).checked, box(45).disabled]).toEqual([false, false]);
    await fireEvent.press(screen.getByTestId('remind-suhoor-0'));
    expect([15, 30, 45, 60].some((m) => box(m).checked)).toBe(false);
    expect(box(0).checked).toBe(true);
  });

  it('says when the next one comes, or that no fast is logged', async () => {
    at(dhaka('2026-12-20', 12));
    chooseSuhoorReminders([15]);
    const both = (
      <>
        <FastingReminders />
        <FastingReminderSettings onLeave={() => {}} />
      </>
    );
    const { unmount } = await render(app(both));
    await settle();
    expect(screen.getByText(/^No suhoor reminder is waiting/)).toBeTruthy();
    await unmount();
    queryClient().clear();
    logs = [log('2026-12-21', 'intended')];
    await render(app(both));
    await settle();
    const { sehri } = timesOf('2026-12-21');
    const hm = new Date(+sehri - 15 * 60_000 + 6 * 3_600_000).toISOString().slice(11, 16);
    expect(screen.getByText(`Next suhoor reminder: Monday 21 December, ${hm} AM`)).toBeTruthy();
  });

  it('say nothing about her days: that stands on her own page', async () => {
    applyServerProfile('u1', { gender: 'female' });
    await open();
    expect(screen.queryByText(/Rayhanah/)).toBeNull();
  });

  it('explains late reminders and offers the exact-alarm setting', async () => {
    phone.exact = false;
    chooseSuhoorReminders([30]);
    await open();
    expect(screen.getByText(/up to an hour late/)).toBeTruthy();
    expect(screen.getByText(/90 minutes before suhoor ends/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('remind-late'));
    await settle();
    expect(screen.queryByTestId('remind-late')).toBeNull();
  });

  it('asks for a place first, since the times need one', async () => {
    clearPlace();
    chooseIftarReminder(true);
    await open();
    await fireEvent.press(screen.getByTestId('remind-place'));
    expect(mockPush).toHaveBeenCalledWith('/place');
  });
});

it('knows nothing of Rayhanah days (rule 7, D40)', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : [p];
    });
  for (const f of [...files('src/features/notifications'), 'src/platform/reminders.ts']) {
    const imports = readFileSync(f, 'utf8').match(/from '[^']+'/g) ?? [];
    expect(imports.filter((i) => /rayhanah|cycle/i.test(i))).toEqual([]);
  }
});
