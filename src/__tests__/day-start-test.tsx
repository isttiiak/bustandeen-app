import {
  fastDate,
  getIslamicDay,
  getTrackingDay,
  loadZoneLookup,
  nightDate,
  type DayStartMode,
} from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { clearPlace, savePlace } from '@/features/place/store';
import { salatToday } from '@/features/salat/logic/salatDay';
import { DayStartSetting } from '@/features/settings/components/DayStartSetting';
import {
  chooseDayStart,
  DAY_START_DOMAIN,
  syncDayStartFromServer,
  useDayStart,
} from '@/features/settings/dayStart';
import { setLang } from '@/features/settings/langStore';
import { createZikrRepo } from '@/features/zikr/data/repo';
import { createZikrSyncRepo } from '@/features/zikr/data/sync';
import { zikrToday } from '@/features/zikr/logic/day';
import { createZikrStore } from '@/features/zikr/store';
import { ApiError, httpError } from '@/lib/api/errors';
import { prefStore } from '@/lib/prefs';
import { appOutbox, flushAppOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';
import { createOutboxRepo } from '@/sync/outbox/repo';

// When the counter day starts (P2-14 part A): the choice on the phone, on the account, and what it moves.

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
  status: 'signed_out',
  verified: false,
  user: null,
};
jest.mock('@/features/auth/store', () => ({
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

const KEY = 'bustandeen_day_start_mode';
const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
/** 2026-12-21 at Dhaka's clock: Fajr about 05:15, Maghrib 17:19. */
const dhakaAt = (h: number, day = 21) => new Date(Date.UTC(2026, 11, day, h - 6));
const signIn = (verified = true) =>
  Object.assign(mockAuth, { status: 'signed_in', verified, user: { uid: 'u1' } });
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
};
const sent = () =>
  (api.request.mock.calls as [string, { method: string; body: unknown }][]).map(([path, o]) => [
    path,
    o.method,
    o.body,
  ]);

beforeEach(async () => {
  setLang('en');
  savePlace(DHAKA);
  await loadZoneLookup();
  jest.useFakeTimers({
    now: dhakaAt(13),
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  resetAppOutboxForTests();
  api.request.mockReset().mockResolvedValue({ ok: true });
  Object.assign(mockAuth, { status: 'signed_out', verified: false, user: null });
});
afterEach(() => {
  jest.useRealTimers();
  clearPlace();
  prefStore.remove(KEY);
});

describe('what the choice moves', () => {
  const at1am = dhakaAt(1);
  const evening = dhakaAt(18);
  let others: unknown;
  beforeEach(() => {
    others = [at1am, evening].map((d) => [fastDate(d), nightDate(d), getIslamicDay(d)]);
  });
  it.each<[DayStartMode, string, string]>([
    ['fajr', '2026-12-20', '2026-12-21'],
    ['midnight', '2026-12-21', '2026-12-21'],
    ['maghrib', '2026-12-21', '2026-12-22'],
  ])('%s: the counter day at 1 AM and after Maghrib; prayers stay', (mode, night, dusk) => {
    chooseDayStart(mode);
    expect(getTrackingDay(at1am)).toBe(night);
    expect(getTrackingDay(evening)).toBe(dusk);
    // The prayer date never follows the setting (rule 5).
    expect(salatToday(at1am)).toBe('2026-12-20');
    expect(salatToday(evening)).toBe('2026-12-21');
    // Nor do the fast, the night and the Islamic day.
    expect([at1am, evening].map((d) => [fastDate(d), nightDate(d), getIslamicDay(d)])).toEqual(
      others
    );
  });

  it.each<DayStartMode>(['fajr', 'midnight', 'maghrib'])(
    '%s without a place is the plain date',
    (mode) => {
      clearPlace();
      chooseDayStart(mode);
      const local = (d: Date) =>
        [d.getFullYear(), d.getMonth() + 1, d.getDate()]
          .map((n) => String(n).padStart(2, '0'))
          .join('-');
      expect(getTrackingDay(at1am)).toBe(local(at1am));
      expect(getTrackingDay(evening)).toBe(local(evening));
    }
  );

  it.each<[DayStartMode, DayStartMode, string]>([
    ['fajr', 'maghrib', '2026-12-21'],
    ['maghrib', 'fajr', '2026-12-22'],
  ])('a zikr batch waiting to be sent keeps its day (%s to %s)', async (from, to, day) => {
    const helpers = jest.requireActual('../../jest/sqlite');
    const db = helpers.runner(await helpers.openMigrated());
    const clock = () => ({
      now: evening.getTime(),
      today: zikrToday(evening),
      timezoneOffset: 360,
    });
    chooseDayStart(from);
    createZikrRepo(db, 'u1').increment(clock().today, 'SubhanAllah', evening.getTime());
    const sync = createZikrSyncRepo(db, () => 'op-1');
    sync.stage('u1', clock());
    const waiting = () => createOutboxRepo(db).unsentOps('u1', 'zikr');
    const before = waiting();
    expect(before).toHaveLength(1);
    expect(before[0]).toMatchObject({ trackingDay: day });
    expect(JSON.parse(before[0]!.body)).toMatchObject({ today: day });
    chooseDayStart(to);
    sync.redateFuture('u1', clock());
    expect(waiting()).toEqual(before);
  });

  it('zikr already counted keeps its day', async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    const db = helpers.runner(await helpers.openMigrated());
    const store = createZikrStore({
      open: async () => db,
      now: () => evening.getTime(),
      prefs: prefStore,
    });
    await store.start();
    store.increment();
    expect(store.get()).toMatchObject({ day: '2026-12-21', todayTotal: 1 });
    chooseDayStart('maghrib');
    expect(store.refreshDay()).toBe(true);
    expect(store.get()).toMatchObject({ day: '2026-12-22', todayTotal: 0 });
    chooseDayStart('fajr');
    store.refreshDay();
    expect(store.get()).toMatchObject({ day: '2026-12-21', todayTotal: 1 });
  });
});

describe('the account copy', () => {
  it('a guest choice stays on the phone', async () => {
    chooseDayStart('midnight');
    await settle();
    expect(prefStore.getString(KEY)).toBe('midnight');
    expect(api.request).not.toHaveBeenCalled();
  });

  it('signed in, sends the choice with the prayer date', async () => {
    signIn();
    chooseDayStart('maghrib');
    await settle();
    expect(sent()).toEqual([
      ['/user/me', 'PATCH', { dayStartMode: 'maghrib', prayerDatesFrom: '2026-12-21' }],
    ]);
    // Chosen again: sent again, in case the account missed it (as on the website).
    chooseDayStart('maghrib');
    await settle();
    expect(api.request).toHaveBeenCalledTimes(2);
  });

  it('takes the server copy at sign-in, and ignores one it does not know', async () => {
    await syncDayStartFromServer('u1', { dayStartMode: 'midnight' }, () => true);
    expect(prefStore.getString(KEY)).toBe('midnight');
    await syncDayStartFromServer('u1', { dayStartMode: 'noon' }, () => true);
    await syncDayStartFromServer('u1', undefined, () => true);
    expect(prefStore.getString(KEY)).toBe('midnight');
  });

  it('keeps a choice made here that is still on its way', async () => {
    signIn(false);
    chooseDayStart('midnight');
    await settle();
    await syncDayStartFromServer('u1', { dayStartMode: 'fajr' }, () => true);
    expect(prefStore.getString(KEY)).toBe('midnight');
  });

  it('a choice that waited for days goes out with the prayer date of the sending', async () => {
    signIn();
    api.request.mockRejectedValue(new ApiError({ kind: 'network' }));
    chooseDayStart('maghrib');
    await settle();
    const outbox = await appOutbox();
    const before = outbox.unsentOps('u1', DAY_START_DOMAIN)[0]!;
    const mark = { ownerUid: 'u1', domain: 'salat', method: 'PATCH' as const, path: '/salat' };
    outbox.enqueue({ ...mark, body: { date: '2026-12-21' } });
    jest.setSystemTime(dhakaAt(13, 26));
    // The server's rule: a day more than two back is refused.
    api.request
      .mockReset()
      .mockImplementation((_p: string, o: { body: Record<string, string> }) =>
        (o.body.prayerDatesFrom ?? '9') < '2026-12-24'
          ? Promise.reject(httpError(400, { code: 'client_day_mismatch' }, null))
          : Promise.resolve({ ok: true })
      );
    await flushAppOutbox();
    // Its place and its id stay, and a prayer marked meanwhile keeps its own date.
    expect(sent()).toEqual([
      ['/user/me', 'PATCH', { dayStartMode: 'maghrib', prayerDatesFrom: '2026-12-26' }],
      ['/salat', 'PATCH', { date: '2026-12-21' }],
    ]);
    expect(api.request.mock.calls[0][1].opId).toBe(before.id);
    expect((await appOutbox()).unsent('u1', DAY_START_DOMAIN)).toBe(0);
  });
});

describe('the setting', () => {
  it('chooses, and redraws whoever reads it', async () => {
    const Reader = () => <RNText testID="mode">{useDayStart()}</RNText>;
    await render(
      <>
        <DayStartSetting />
        <Reader />
      </>
    );
    expect(screen.getByTestId('day-start-fajr')).toBeSelected();
    await fireEvent.press(screen.getByTestId('day-start-maghrib'));
    expect(screen.getByTestId('day-start-maghrib')).toBeSelected();
    expect(screen.getByTestId('mode')).toHaveTextContent('maghrib');
  });

  it('asks for a place only where the choice needs one', async () => {
    await render(<DayStartSetting />);
    expect(screen.queryByTestId('day-start-nudge')).toBeNull();
    await act(async () => clearPlace());
    expect(screen.getByTestId('day-start-nudge')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('day-start-midnight'));
    expect(screen.queryByTestId('day-start-nudge')).toBeNull();
  });

  it.each(['en', 'bn'] as const)('explains each choice (%s)', async (lang) => {
    setLang(lang);
    const words = jest.requireActual(`../locales/${lang}/common.json`).settings;
    await render(<DayStartSetting />);
    await fireEvent.press(
      screen.getByLabelText(words.dayStartInfoAria.replace('{{option}}', words.dayStartMaghrib))
    );
    for (const p of words.dayStartMaghribInfoBody.split('\n\n'))
      expect(screen.getByText(p)).toBeTruthy();
    expect(screen.getByText(words.dayStartInfoAppliesTo)).toBeTruthy();
    // Reading about a choice does not make it.
    expect(prefStore.getString(KEY)).toBeUndefined();
  });
});
