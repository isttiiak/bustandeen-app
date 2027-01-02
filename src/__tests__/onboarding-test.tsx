import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getCalcMethod } from '@bustandeen/core';
import * as Notifications from 'expo-notifications';
import { BackHandler } from 'react-native';

import { applyServerProfile } from '@/features/auth/profile';
import type { AuthSnapshot, AuthStore } from '@/features/auth/store';
import {
  DAY_AT,
  DAY_FROM,
  DAY_TO,
  featureAt,
  GROWN_AT,
  moonAt,
  nightAt,
  sunAt,
} from '@/features/onboarding/logic/day';
import {
  canSkip,
  nextStep,
  previousStep,
  progress,
  STEPS,
  type Step,
} from '@/features/onboarding/logic/flow';
import { PLANT_COLOURS, plantPaths } from '@/features/onboarding/logic/plant';
import { Onboarding } from '@/features/onboarding/screens/Onboarding';
import {
  finishStory,
  goTo,
  noteRead,
  replayStory,
  restartStoryForTests,
  storyNow,
} from '@/features/onboarding/store';
import { clearPlace, getSavedPlace, savePlace } from '@/features/place/store';
import { changeLang } from '@/lib/i18n';
import { kv } from '@/lib/kv';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import type { FixResult } from '@/platform/location';
import { setThemeMode } from '@/theme/ThemeProvider';

let mockPath = '/';
const mockRouter = { push: jest.fn(), dismissTo: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPath,
}));
const mockRequest = jest.fn((..._args: unknown[]) => Promise.resolve({}));
let mockFix: (fix: FixResult) => void = () => {};
jest.mock('@/platform/location', () => ({
  ...jest.requireActual('@/platform/location'),
  getOneFix: () => new Promise((res) => (mockFix = res)),
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: { request: (...args: unknown[]) => mockRequest(...args) },
}));
jest.mock('@/features/salat/hooks/useSalatReads', () => ({
  useSalatDebt: () => ({ data: { counting: true } }),
}));
jest.mock('@/features/salat/hooks/useSalatDebtEdit', () => ({
  useSalatDebtCounting: () => ({ mutate: jest.fn(), isPending: false, isError: false }),
}));
jest.mock('@/features/auth/hooks/useSaveGender', () => ({
  useSaveGender: () => ({ mutate: jest.fn(), isPending: false, isError: false }),
}));

const phone = (Notifications as unknown as { __phone: { shown: boolean; exact: boolean } }).__phone;
const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };

const GUEST: AuthSnapshot = { status: 'guest', user: null, verified: false, ended: null };
const SIGNED_IN = {
  status: 'signed_in',
  user: { uid: 'u1' },
  verified: true,
  ended: null,
} as unknown as AuthSnapshot;

/** The user in the server's answer to a sign-in (`/auth/verify`). It has no date of the account. */
const answer = (onboardedAt: string | null) => ({
  uid: 'u1',
  displayName: 'Test Person',
  onboardingRequired: true,
  onboardedAt,
});

function fakeStore(first: AuthSnapshot = GUEST) {
  let snap = first;
  const listeners = new Set<() => void>();
  const store = {
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    get: () => snap,
    google: { signIn: jest.fn(async () => true) },
  } as unknown as AuthStore;
  return {
    store,
    become: (next: AuthSnapshot) => {
      snap = next;
      listeners.forEach((l) => l());
    },
  };
}

const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
async function open(store = fakeStore().store) {
  const view = await render(<Onboarding store={store} />);
  await wait(1500);
  return view;
}
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await wait(50);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  kv.clearAll();
  clearPlace();
  restartStoryForTests();
  mockPath = '/';
  phone.shown = true;
  phone.exact = true;
});
afterEach(async () => {
  await act(async () => {
    changeLang('en');
    setThemeMode('night');
  });
  jest.useRealTimers();
});

describe('who sees it', () => {
  it('opens for a new person and not for one who used the app before', () => {
    expect(storyNow()).toMatchObject({ open: true, step: 'welcome' });

    for (const key of [PREF_KEYS.location, PREF_KEYS.profile, PREF_KEYS.lang]) {
      kv.clearAll();
      prefStore.setString(key, 'x');
      restartStoryForTests();
      expect(storyNow().open).toBe(false);
    }
  });

  it('comes back to the same page after the app was closed, also when a language was chosen first', () => {
    storyNow();
    changeLang('bn');
    restartStoryForTests();
    expect(storyNow()).toMatchObject({ open: true, step: 'welcome' });

    goTo('note');
    noteRead();
    goTo('look');
    restartStoryForTests();
    expect(storyNow()).toMatchObject({ open: true, step: 'look', noteSeen: true });
  });

  it('is done for good, until the person asks for it in More', async () => {
    finishStory();
    restartStoryForTests();
    expect(storyNow().open).toBe(false);
    await open();
    expect(screen.queryByTestId('onboarding')).toBeNull();

    await act(async () => replayStory());
    expect(storyNow()).toMatchObject({ open: true, step: 'welcome' });
  });
});

describe('the order', () => {
  const walk = (facts: { hasPlace: boolean; signedIn: boolean }) => {
    const seen: Step[] = ['welcome'];
    for (let s = nextStep('welcome', facts); s; s = nextStep(s, facts)) seen.push(s);
    return seen;
  };

  it('asks about times and reminders only with a place, and for an account only a guest', () => {
    expect(walk({ hasPlace: true, signedIn: false })).toEqual([
      'welcome',
      'day',
      'place',
      'times',
      'note',
      'reminders',
      'look',
      'account',
    ]);
    expect(walk({ hasPlace: false, signedIn: true })).toEqual([
      'welcome',
      'day',
      'place',
      'note',
      'look',
    ]);
  });

  it('goes back over the same pages, and never back from a new account', () => {
    expect(previousStep('note', { hasPlace: false, signedIn: false })).toBe('place');
    expect(previousStep('note', { hasPlace: true, signedIn: false })).toBe('times');
    expect(previousStep('welcome', { hasPlace: true, signedIn: false })).toBeNull();
    expect(previousStep('choices', { hasPlace: true, signedIn: true })).toBeNull();
  });

  it('has no Skip on the honest note', () => {
    expect(STEPS.filter((s) => !canSkip(s))).toEqual(['welcome', 'note', 'account', 'choices']);
    expect(progress('note', { hasPlace: false, signedIn: false })).toEqual({ at: 4, of: 6 });
  });
});

describe('looking again, from More', () => {
  const again = async (store = fakeStore(SIGNED_IN).store) => {
    finishStory();
    replayStory();
    return open(store);
  };
  const walked = (hasPlace: boolean, signedIn: boolean) => {
    const seen: Step[] = [];
    const facts = { hasPlace, signedIn, again: true };
    for (let s = nextStep('welcome', facts); s; s = nextStep(s, facts)) seen.push(s);
    return seen;
  };
  /** The phone's back button: the newest listener answers. */
  const phoneBack = async () => {
    const calls = jest.mocked(BackHandler.addEventListener).mock.calls;
    await act(async () => void calls[calls.length - 1]![1](undefined as never));
    await wait(50);
  };
  let exit: jest.SpyInstance;
  beforeEach(() => {
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation(() => ({ remove: () => undefined }) as never);
    exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => true);
  });
  afterEach(() => jest.restoreAllMocks());

  it('every page has Skip, the first one too, and it leaves at once without the note', async () => {
    for (const step of ['welcome', 'day', 'note'] as const) {
      const view = await again();
      await act(async () => goTo(step));
      await wait(50);
      expect(screen.getByTestId(`story-${step}`)).toBeTruthy();
      await press('story-skip');
      expect(storyNow().open).toBe(false);
      expect(screen.queryByTestId('onboarding')).toBeNull();
      await view.unmount();
    }
  });

  it('is never saved as unfinished: after a restart the app opens on Home', async () => {
    await again();
    await press('story-next');
    await press('story-next');
    expect(screen.getByTestId('story-note')).toBeTruthy();
    expect(prefStore.getString(PREF_KEYS.onboarding)).toBe('done');
    restartStoryForTests();
    expect(storyNow().open).toBe(false);
  });

  it('is over when the app was closed but Android kept its code running', async () => {
    const view = await again();
    await press('story-next');
    await view.unmount();
    expect(storyNow().open).toBe(false);
  });

  it("the phone's back button goes a page back, and from the first page to Home, not out of the app", async () => {
    await again();
    await press('story-next');
    await phoneBack();
    expect(screen.getByTestId('story-welcome')).toBeTruthy();
    await phoneBack();
    expect(storyNow().open).toBe(false);
    expect(exit).not.toHaveBeenCalled();
  });

  it('shows the pages that explain and none that asks: no place, reminders, look or account, also for a guest', async () => {
    const all: Step[][] = [true, false].flatMap((hasPlace) =>
      [true, false].map((signedIn) =>
        STEPS.filter((s) => s === 'welcome' || walked(hasPlace, signedIn).includes(s))
      )
    );
    for (const seen of all) expect(seen).toEqual(['welcome', 'day', 'note']);
    await again(fakeStore().store);
    expect(screen.queryByTestId('story-have-account')).toBeNull();
    await press('story-next');
    await press('story-next');
    expect(screen.getByTestId('story-note')).toBeTruthy();
    await press('story-next');
    expect(storyNow().open).toBe(false);
  });

  it('the real first start stays as it was: no Skip on its first page, kept when closed, back leaves the app', async () => {
    const view = await open();
    expect(screen.queryByTestId('story-skip')).toBeNull();
    await phoneBack();
    expect(exit).toHaveBeenCalledTimes(1);
    await press('story-next');
    await view.unmount();
    expect(storyNow()).toMatchObject({ open: true, step: 'day' });
    restartStoryForTests();
    expect(storyNow()).toMatchObject({ open: true, step: 'day' });
  });
});

describe('the garden', () => {
  it('grows on every page', () => {
    const sizes = STEPS.map((s) => GROWN_AT[s]);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
  });

  it('draws a plant at every size without a broken number', () => {
    for (let g = 0; g <= 7; g += 0.05) {
      const paths = plantPaths(g);
      for (const c of PLANT_COLOURS) expect(paths[c]).not.toMatch(/NaN|Infinity|undefined|e-/);
    }
    expect(plantPaths(2).petal).toBe('M0 0');
    expect(plantPaths(7).petal.length).toBeGreaterThan(50);
  });

  it('lets the sun set after Maghrib and the moon follow, and meets the next day without a jump', () => {
    const horizon = 226;
    expect(sunAt(1.6).y).toBeLessThan(100);
    expect(sunAt(3.5).y).toBeGreaterThan(horizon);
    expect(moonAt(3.3).y).toBeGreaterThan(horizon);
    expect(moonAt(DAY_AT.look).y).toBeLessThan(120);
    expect(moonAt(DAY_TO).y).toBeGreaterThan(horizon);
    expect(nightAt(2)).toBe(0);
    expect(nightAt(4.3)).toBe(1);
    expect(nightAt(DAY_TO)).toBeCloseTo(nightAt(DAY_FROM), 5);
    expect([0, 1, 2, 3, 4, 5].map((d) => featureAt(d))).toEqual([0, 1, 2, 3, 4, 4]);
  });
});

describe('the story', () => {
  it('covers Home as one layer, or Android 10 draws the tab bar over its buttons', async () => {
    await open();
    expect(screen.getByTestId('onboarding').props.renderToHardwareTextureAndroid).toBe(true);
  });

  it('walks from the first page to Home by a typed city, and saves what was chosen', async () => {
    await open();
    await press('story-next');
    expect(screen.getByTestId('story-day')).toBeTruthy();
    await press('story-next');
    await press('story-type');
    await fireEvent.changeText(screen.getByTestId('story-city'), 'Dhaka');
    await wait(400);
    await press('story-city-0');

    // The page of the times comes at once, with the defaults of the country, which are not saved as a choice.
    expect(screen.getByText('Your day in Dhaka')).toBeTruthy();
    expect(prefStore.getString(PREF_KEYS.location)).toContain('Dhaka');
    expect(prefStore.getString(PREF_KEYS.calcMethod)).toBeUndefined();
    expect(getCalcMethod()).toBe('Karachi');
    await press('story-next');

    expect(screen.queryByTestId('story-skip')).toBeNull();
    await press('story-next');
    await press('story-remind-dhuhr');
    await press('story-remind');
    expect(prefStore.getString(PREF_KEYS.notifPrayers)).toBe('1');
    expect(prefStore.getString(PREF_KEYS.notifPrayersOff)).toBe('dhuhr');

    await press('story-look-sand');
    expect(prefStore.getString(PREF_KEYS.appThemeMode)).toBe('sand');
    await press('story-next');
    await press('story-guest');
    expect(screen.queryByTestId('onboarding')).toBeNull();
    expect(prefStore.getString(PREF_KEYS.onboarding)).toBe('done');
    // Nothing of it was sent: the place stays on this phone.
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('shows the next thing at a tap on the card, so nobody waits for it', async () => {
    await open();
    await press('story-next');
    const label = () => screen.getByTestId('story-feature').props.accessibilityLabel as string;
    const seen = [label()];
    for (let i = 0; i < 4; i++) {
      await press('story-feature');
      seen.push(label());
    }
    expect(new Set(seen).size).toBe(5);
    await press('story-feature');
    expect(label()).toBe(seen[0]);
  });

  it('goes on by itself when the phone finds the place, and to the city field when it does not', async () => {
    goTo('place');
    await open();
    await press('story-locate');
    await act(async () => mockFix({ kind: 'failed' }));
    expect(screen.getByTestId('story-city')).toBeTruthy();
    await press('story-back');
    await press('story-locate');
    await act(async () => mockFix({ kind: 'ok', ...DHAKA }));
    await wait(500);
    expect(getSavedPlace()).not.toBeNull();
    expect(screen.getByTestId('story-times')).toBeTruthy();
    // The schools by their names, none of them "standard", and when Asr begins for the chosen one.
    expect(screen.getByText('Shāfiʿī, Mālikī, Ḥanbalī')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ḥanafī'));
    expect(screen.getByText("ʿAṣr when an object's shadow is twice its length.")).toBeTruthy();
  });

  it('lets the person go on while the phone looks, and drops a place that comes late', async () => {
    goTo('place');
    await open();
    await press('story-locate');
    await press('story-type');
    expect(screen.getByTestId('story-city')).toBeTruthy();
    await act(async () => mockFix({ kind: 'ok', ...DHAKA }));
    await wait(500);
    expect(screen.getByTestId('story-city')).toBeTruthy();
    await press('story-back');

    await press('story-locate');
    await press('story-not-now');
    expect(screen.getByTestId('story-note')).toBeTruthy();
    await act(async () => mockFix({ kind: 'ok', ...DHAKA }));
    await wait(500);
    expect(screen.getByTestId('story-note')).toBeTruthy();
    expect(getSavedPlace()).toBeNull();
  });

  it('opens the sign-up for an email, as who comes this far is mostly new', async () => {
    goTo('account');
    await open();
    await press('story-email');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-up');
  });

  it('Skip shows the honest note once, then Home', async () => {
    await open();
    await press('story-next');
    await press('story-skip');
    expect(screen.getByTestId('story-note')).toBeTruthy();
    await press('story-next');
    expect(storyNow().open).toBe(false);
  });

  it('leaves reminders off when the phone says no', async () => {
    savePlace(DHAKA);
    goTo('reminders');
    phone.shown = false;
    await open();
    await press('story-remind');
    expect(prefStore.getString(PREF_KEYS.notifPrayers)).toBeUndefined();
    expect(screen.getByTestId('story-look')).toBeTruthy();
  });

  it('explains the second permission before the phone opens its setting', async () => {
    savePlace(DHAKA);
    goTo('reminders');
    phone.exact = false;
    await open();
    await press('story-remind');
    expect(screen.getByTestId('story-exact')).toBeTruthy();
    await press('story-not-now');
    expect(phone.exact).toBe(false);
    expect(prefStore.getString(PREF_KEYS.notifPrayers)).toBe('1');
    expect(screen.getByTestId('story-look')).toBeTruthy();
  });

  it('is in Bangla as soon as it is chosen, and keeps the name in Latin letters', async () => {
    await open();
    await act(async () => changeLang('bn'));
    expect(screen.getAllByText(/^.?Bustandeen আপনার/).length).toBe(1);
    expect(screen.queryByText(/বুস্তানদীন/)).toBeNull();
  });
});

describe('the account', () => {
  it('asks a new account two things, and tells the server the introduction was seen', async () => {
    goTo('account');
    const { store, become } = fakeStore();
    await open(store);
    applyServerProfile('u1', answer(null));
    await act(async () => become(SIGNED_IN));
    await wait(50);
    expect(screen.getByTestId('story-choices')).toBeTruthy();
    expect(screen.queryByTestId('story-back')).toBeNull();
    await press('story-next');
    expect(storyNow().open).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith('/user/me', {
      method: 'PATCH',
      body: { onboarded: true },
      asUid: 'u1',
    });
  });

  it('takes a known account straight to Home', async () => {
    goTo('account');
    const { store, become } = fakeStore();
    await open(store);
    applyServerProfile('u1', answer('2026-01-01T00:00:00.000Z'));
    await act(async () => become(SIGNED_IN));
    await wait(50);
    expect(storyNow().open).toBe(false);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('takes an account from before the introduction existed straight to Home', async () => {
    goTo('account');
    const { store, become } = fakeStore();
    await open(store);
    applyServerProfile('u1', { uid: 'u1', onboardingRequired: false, onboardedAt: null });
    await act(async () => become(SIGNED_IN));
    await wait(50);
    expect(storyNow().open).toBe(false);
  });

  it('does not wait for ever when the server cannot answer', async () => {
    goTo('account');
    const { store, become } = fakeStore();
    await open(store);
    await act(async () => become({ ...SIGNED_IN, verified: false }));
    await wait(1000);
    expect(storyNow().open).toBe(true);
    await wait(8000);
    expect(storyNow().open).toBe(false);
  });

  it('goes on with the place after signing in from the first page', async () => {
    const { store, become } = fakeStore();
    const view = await open(store);
    await press('story-have-account');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in');
    mockPath = '/sign-in';
    await view.rerender(<Onboarding store={store} />);
    await act(async () => become(SIGNED_IN));
    await wait(50);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(storyNow()).toMatchObject({ open: true, step: 'place' });
  });
});
