import { loadZoneLookup } from '@bustandeen/core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { applyHijriChoice, readHijriChoice } from '@/features/hijri/logic/inputs';
import { HIJRI_DOMAIN, chooseHijri, syncHijriFromServer } from '@/features/hijri/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';
import { appOutbox, resetAppOutboxForTests } from '@/sync/appOutbox';

// The Hijri date choice (EV-07 step 4, web `HijriDateSetting`): Automatic or a day either way, on the phone at once
// and, signed in, on the profile through the outbox.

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
// A fresh in-memory database with the real migrations each time the outbox opens.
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
  useAuth: () => mockAuth,
  authStore: () => ({ get: () => mockAuth, subscribe: () => () => true }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };

const KEYS = [
  PREF_KEYS.hijriCountry,
  PREF_KEYS.moonSighting,
  PREF_KEYS.hijriOffset,
  PREF_KEYS.hijriManual,
];
const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };
/** 2026-12-21 at Dhaka's clock. Umm al-Qura: 12 Rajab 1448 until Maghrib (17:19). */
const dhakaAt = (h: number) => new Date(Date.UTC(2026, 11, 21, h - 6));
/** Bangladesh began Rajab a day after Umm al-Qura. */
const LATE_RAJAB = {
  id: 'test-bd-rajab-1448',
  country: 'BD',
  hijriYear: 1448,
  hijriMonth: 7,
  startDate: '2026-12-11',
  effectiveFrom: '2026-12-10',
  offset: -1,
  note: '',
  sourceUrl: 'https://moonsighting.example.org/rajab-1448',
};
const withRecord = () => {
  prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
  prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([LATE_RAJAB]));
};
const signIn = () =>
  Object.assign(mockAuth, { status: 'signed_in', verified: true, user: { uid: 'u1' } });
/** Lets the outbox's promises (database open, send) run. */
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
};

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
  KEYS.forEach((k) => prefStore.remove(k));
});

describe('the choice on the phone (web setHijriAdjustment / setHijriAutomatic)', () => {
  const memory = (): PrefStore => {
    const data = new Map<string, string>();
    return {
      getString: (k) => data.get(k),
      setString: (k, v) => void data.set(k, v),
      remove: (k) => void data.delete(k),
    };
  };

  it('stores an offset as chosen, and Automatic as 0 not chosen', () => {
    const store = memory();
    expect(readHijriChoice(store)).toBeNull();
    expect(applyHijriChoice(store, 1)).toBe(true);
    expect(store.getString(PREF_KEYS.hijriOffset)).toBe('1');
    expect(store.getString(PREF_KEYS.hijriManual)).toBe('1');
    expect(readHijriChoice(store)).toBe(1);
    expect(applyHijriChoice(store, 1)).toBe(false);
    // 0 chosen is Umm al-Qura itself, not Automatic.
    applyHijriChoice(store, 0);
    expect(readHijriChoice(store)).toBe(0);
    applyHijriChoice(store, null);
    expect(store.getString(PREF_KEYS.hijriOffset)).toBe('0');
    expect(store.getString(PREF_KEYS.hijriManual)).toBe('0');
    expect(readHijriChoice(store)).toBeNull();
    // Out of range is 0 (core `clampOffset`), as the server copy.
    applyHijriChoice(store, 5);
    expect(store.getString(PREF_KEYS.hijriOffset)).toBe('0');
  });
});

describe('the profile copy', () => {
  it('a guest choice stays on the phone', async () => {
    chooseHijri(-1);
    await settle();
    expect(readHijriChoice(prefStore)).toBe(-1);
    expect(api.request).not.toHaveBeenCalled();
  });

  it('signed in, the latest choice goes to the profile (null = Automatic)', async () => {
    signIn();
    chooseHijri(-1);
    await settle();
    chooseHijri(null);
    await settle();
    const calls = api.request.mock.calls as [string, { method: string; body: unknown }][];
    expect(calls.map(([path, o]) => [path, o.method, o.body])).toEqual([
      ['/user/me', 'PATCH', { hijriOffset: -1 }],
      ['/user/me', 'PATCH', { hijriOffset: null }],
    ]);
    expect((await appOutbox()).unsent('u1', HIJRI_DOMAIN)).toBe(0);
    expect(readHijriChoice(prefStore)).toBeNull();
  });

  it('takes the server copy at sign-in, unless a newer choice is still on its way', async () => {
    await syncHijriFromServer('u1', { hijriOffset: 1, hijriManual: true }, () => true);
    expect(readHijriChoice(prefStore)).toBe(1);

    signIn();
    // The send never answers: the choice stays on its way.
    api.request.mockReturnValue(new Promise(() => {}));
    chooseHijri(-1);
    await settle();
    expect((await appOutbox()).unsent('u1', HIJRI_DOMAIN)).toBe(1);
    await syncHijriFromServer('u1', { hijriOffset: 1, hijriManual: true }, () => true);
    expect(readHijriChoice(prefStore)).toBe(-1);
  });
});

describe('the setting', () => {
  it('shows what Automatic does, with the announcement', async () => {
    withRecord();
    await render(<HijriDateSetting />);
    expect(
      screen.getByText(
        "Follows Bangladesh's moon announcements by itself. Rajab began there on 11 Dec 2026, one day after Umm al-Qura."
      )
    ).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /^Automatic/ })).toBeSelected();
    expect(
      screen.getByRole('link', { name: 'Announcement: moonsighting.example.org' })
    ).toBeOnTheScreen();
    expect(screen.getByTestId('hijri-today')).toHaveTextContent(/^Today: 11 Rajab 1448 AH/);
  });

  it('links to an announcement only over https', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    for (const sourceUrl of ['http://moonsighting.example.org/rajab', 'intent://example.org']) {
      prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify([{ ...LATE_RAJAB, sourceUrl }]));
      const view = await render(<HijriDateSetting />);
      expect(screen.getByText(/Rajab began there on 11 Dec 2026/)).toBeOnTheScreen();
      expect(screen.queryByTestId('hijri-source')).toBeNull();
      await view.unmount();
    }
  });

  it('a month announced for tomorrow has not begun yet', async () => {
    withRecord();
    jest.setSystemTime(new Date(Date.UTC(2026, 11, 10, 7)));
    await render(<HijriDateSetting />);
    expect(screen.getByText(/Rajab begins there on 11 Dec 2026/)).toBeOnTheScreen();
  });

  it('says when there is no announcement, or no country', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    const view = await render(<HijriDateSetting />);
    expect(
      screen.getByText(
        'No moon-sighting announcement for Bangladesh yet, so the Umm al-Qura calendar is used.'
      )
    ).toBeOnTheScreen();
    await view.unmount();
    prefStore.remove(PREF_KEYS.hijriCountry);
    await render(<HijriDateSetting />);
    expect(screen.getByText(/Your country is not known on this device/)).toBeOnTheScreen();
  });

  it('a chosen day wins over the record, and the date follows at once', async () => {
    withRecord();
    await render(<HijriDateSetting />);
    await fireEvent.press(screen.getByRole('radio', { name: /^\+1 day: / }));
    expect(screen.getByRole('radio', { name: /^\+1 day: / })).toBeSelected();
    expect(screen.getByRole('radio', { name: /^Automatic/ })).not.toBeSelected();
    expect(screen.getByTestId('hijri-today')).toHaveTextContent(/^Today: 13 Rajab 1448 AH/);
    expect(prefStore.getString(PREF_KEYS.hijriManual)).toBe('1');
  });

  it('an own setting is told it does not follow announcements, and can go back', async () => {
    withRecord();
    await render(<HijriDateSetting />);
    expect(screen.queryByTestId('hijri-offer')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: /^−1 day: / }));
    expect(screen.getByText(/may differ from Bangladesh's announcements/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Use Automatic' }));
    expect(screen.getByRole('radio', { name: /^Automatic/ })).toBeSelected();
    expect(screen.queryByTestId('hijri-offer')).toBeNull();
  });

  it('without announcements in the country nothing is offered', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    await render(<HijriDateSetting />);
    await fireEvent.press(screen.getByRole('radio', { name: /^−1 day: / }));
    expect(screen.queryByTestId('hijri-offer')).toBeNull();
  });

  it('offers a day either way with the date each gives, and sends it to the profile', async () => {
    signIn();
    withRecord();
    await render(<HijriDateSetting />);
    expect(screen.getAllByTestId(/^hijri-offset-/)).toHaveLength(3);
    expect(screen.getByTestId('hijri-offset--1')).toHaveAccessibleName('−1 day: 11 Rajab 1448 AH');
    expect(screen.getByTestId('hijri-offset-0')).toHaveAccessibleName(
      'Umm al-Qura: 12 Rajab 1448 AH'
    );
    expect(screen.getByTestId('hijri-offset-1')).toHaveAccessibleName('+1 day: 13 Rajab 1448 AH');
    await fireEvent.press(screen.getByTestId('hijri-offset--1'));
    expect(screen.getByTestId('hijri-today')).toHaveTextContent(/^Today: 11 Rajab 1448 AH/);
    await settle();
    const calls = api.request.mock.calls as [string, { body: unknown }][];
    expect(calls.at(-1)?.[1].body).toEqual({ hijriOffset: -1 });
  });

  it('offers Umm al-Qura by name where Automatic gives another date, and sends it (G4)', async () => {
    signIn();
    withRecord();
    await render(<HijriDateSetting />);
    expect(screen.getByTestId('hijri-today')).toHaveTextContent(/^Today: 11 Rajab 1448 AH/);
    await fireEvent.press(screen.getByTestId('hijri-offset-0'));
    expect(screen.getByTestId('hijri-offset-0')).toBeSelected();
    expect(screen.getByTestId('hijri-today')).toHaveTextContent(/^Today: 12 Rajab 1448 AH/);
    await settle();
    const calls = api.request.mock.calls as [string, { body: unknown }][];
    expect(calls.at(-1)?.[1].body).toEqual({ hijriOffset: 0 });
  });

  it('does not offer Umm al-Qura to someone new where Automatic gives the same date', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    await render(<HijriDateSetting />);
    expect(screen.getAllByTestId(/^hijri-offset-/)).toHaveLength(2);
    expect(screen.queryByTestId('hijri-offset-0')).toBeNull();
  });

  it('keeps a choice that is no longer offered, and lets the person come back to it (D42)', async () => {
    for (const had of [0, 2, -2]) {
      chooseHijri(had);
      const view = await render(<HijriDateSetting />);
      expect(screen.getAllByTestId(/^hijri-offset-/)).toHaveLength(3);
      expect(screen.getByTestId(`hijri-offset-${had}`)).toBeSelected();
      await fireEvent.press(screen.getByTestId('hijri-offset-1'));
      await fireEvent.press(screen.getByTestId(`hijri-offset-${had}`));
      expect(readHijriChoice(prefStore)).toBe(had);
      await view.unmount();
    }
  });

  it('shows a two-day choice made on the website as selected', async () => {
    await syncHijriFromServer('u1', { hijriOffset: -2, hijriManual: true }, () => true);
    await render(<HijriDateSetting />);
    expect(screen.getByRole('radio', { name: /^−2 days: / })).toBeSelected();
    expect(screen.getByRole('radio', { name: /^Automatic/ })).not.toBeSelected();
  });

  it('reads in Bangla', async () => {
    setLang('bn');
    withRecord();
    await render(<HijriDateSetting />);
    expect(screen.getByRole('radio', { name: /^\+১ দিন: / })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /^−১ দিন: / })).toBeOnTheScreen();
    expect(screen.getByTestId('hijri-today')).toHaveTextContent(/^আজ: ১১ রজব ১৪৪৮ হিজরি/);
  });
});
