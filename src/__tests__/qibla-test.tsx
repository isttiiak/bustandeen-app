import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { useEffect as mockUseEffect } from 'react';
import { calcQiblaBearing, loadZoneLookup } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

import { clearPlace, savePlace } from '@/features/place/store';
import { NO_READING_MS } from '@/features/qibla/hooks/useQiblaCompass';
import {
  accuracyLevel,
  ALIGNED_DEG,
  headingOf,
  nextAligned,
  RELEASE_DEG,
  turnToQibla,
  unwrap,
} from '@/features/qibla/logic/heading';
import { QiblaScreen } from '@/features/qibla/screens/QiblaScreen';
import { setLang } from '@/features/settings/langStore';
import en from '@/locales/en/common.json';
import bn from '@/locales/bn/common.json';
import {
  askCompassPermission,
  compassPermission,
  compassSupported,
  getOneFix,
  watchCompass,
  type CompassReading,
} from '@/platform/location';
import { ToastProvider } from '@/ui/Overlays';

// P3-04: the Qibla compass (F-22). The bearing is core's; the heading is the phone's.

jest.mock('@/platform/location', () => ({
  getOneFix: jest.fn(),
  compassSupported: jest.fn(() => true),
  compassPermission: jest.fn(),
  askCompassPermission: jest.fn(),
  watchCompass: jest.fn(),
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: () => true,
    replace: jest.fn(),
    push: jest.fn(),
  }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));

const DHAKA = { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' };

describe('the bearing is core’s (fiqh-adjacent, rule 4)', () => {
  // core's recorded answers (packages/core tests/qibla.test.ts), through the app's import.
  it.each([
    ['Dhaka', 23.8103, 90.4125, 277.5671313767],
    ['London', 51.5074, -0.1278, 118.9872194963],
    ['New York', 40.7128, -74.006, 58.4817010379],
    ['Sydney', -33.8688, 151.2093, 277.499589121],
    ['Madinah', 24.4672, 39.6111, 176.2353260275],
    ['0, 0', 0, 0, 58.508207113],
  ])('%s', (_name, lat, lng, bearing) => {
    expect(calcQiblaBearing(lat, lng)).toBeCloseTo(bearing, 8);
  });
});

describe('where the live compass runs (D34)', () => {
  const { compassSupported: supported } =
    jest.requireActual<typeof import('@/platform/location')>('@/platform/location');
  it('Android 12 (API 31) and up, and iOS; not Android 11 and older', () => {
    expect(supported('android', 31)).toBe(true);
    expect(supported('android', 36)).toBe(true);
    expect(supported('android', 30)).toBe(false);
    expect(supported('android', 29)).toBe(false);
    expect(supported('android', 24)).toBe(false);
    expect(supported('ios', '17.0')).toBe(true);
  });
});

describe('heading helpers', () => {
  it('uses true north when the phone has it, else magnetic', () => {
    expect(headingOf({ trueHeading: 10, magHeading: 12, accuracy: 3 })).toBe(10);
    expect(headingOf({ trueHeading: -1, magHeading: 12, accuracy: 3 })).toBe(12);
    expect(headingOf({ trueHeading: -1, magHeading: -1, accuracy: 0 })).toBeNull();
    expect(headingOf({ trueHeading: 360, magHeading: 0, accuracy: 3 })).toBe(0);
  });

  it('maps the 0-3 accuracy to low / medium / high', () => {
    expect([0, 1, 2, 3].map(accuracyLevel)).toEqual(['low', 'low', 'medium', 'high']);
  });

  it('unwraps so the dial turns the short way across north', () => {
    let s = unwrap(null, 358);
    s = unwrap(s, 2);
    expect(s.unwrapped).toBe(362);
    s = unwrap(s, 356);
    expect(s.unwrapped).toBe(356);
  });

  it('says how far to turn, right positive', () => {
    expect(turnToQibla(277.6, 270)).toBeCloseTo(7.6);
    expect(turnToQibla(10, 350)).toBeCloseTo(20);
    expect(turnToQibla(350, 10)).toBeCloseTo(-20);
    expect(turnToQibla(0, 180)).toBe(180);
  });

  it('aligns within 5 degrees and lets go only beyond 10', () => {
    expect(nextAligned(false, ALIGNED_DEG)).toBe(true);
    expect(nextAligned(false, ALIGNED_DEG + 1)).toBe(false);
    expect(nextAligned(true, RELEASE_DEG)).toBe(true);
    expect(nextAligned(true, -(RELEASE_DEG + 1))).toBe(false);
  });
});

describe('the Qibla screen', () => {
  let send: (r: CompassReading) => void = () => undefined;
  const remove = jest.fn();

  beforeAll(() => loadZoneLookup());
  beforeEach(() => {
    jest.clearAllMocks();
    setLang('en');
    jest.mocked(compassPermission).mockResolvedValue('granted');
    jest.mocked(askCompassPermission).mockResolvedValue('granted');
    jest.mocked(watchCompass).mockImplementation(async (cb) => {
      send = cb;
      return { remove };
    });
  });
  afterEach(async () => {
    await act(async () => clearPlace());
    jest.useRealTimers();
  });

  const fakeTimers = () =>
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const show = async () => {
    const view = await render(
      <ToastProvider>
        <QiblaScreen />
      </ToastProvider>
    );
    await act(async () => {});
    return view;
  };
  const reading = (heading: number, accuracy = 3) =>
    act(async () => send({ trueHeading: heading, magHeading: heading, accuracy }));

  it('with no place asks for one, as the website does, and draws no dial', async () => {
    await show();
    expect(screen.getByText(en.qibla.needLocation)).toBeTruthy();
    expect(screen.queryByTestId('qibla-dial', { includeHiddenElements: true })).toBeNull();
  });

  it('shows core’s bearing for the saved place, rounded', async () => {
    savePlace(DHAKA);
    await show();
    expect(screen.getByTestId('qibla-bearing')).toHaveTextContent('Qibla is 278° from true North');
    expect(screen.getByTestId('qibla-dial', { includeHiddenElements: true })).toBeTruthy();
  });

  it('in Bangla, with Bangla digits', async () => {
    setLang('bn');
    savePlace(DHAKA);
    await show();
    expect(screen.getByTestId('qibla-bearing')).toHaveTextContent(
      'কিবলা সত্যিকারের উত্তর থেকে ২৭৮° কোণে'
    );
  });

  it('turns aligned within 5 degrees, with one haptic, and says so', async () => {
    savePlace(DHAKA);
    await show();
    await reading(200);
    expect(screen.queryByTestId('qibla-aligned')).toBeNull();
    await reading(275);
    expect(screen.getByText(en.qibla.aligned)).toBeTruthy();
    await reading(280);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    await reading(250);
    expect(screen.queryByTestId('qibla-aligned')).toBeNull();
  });

  it('shows the accuracy, and the figure-eight prompt only once low accuracy has lasted', async () => {
    fakeTimers();
    savePlace(DHAKA);
    await show();
    await reading(100, 3);
    expect(screen.getByTestId('qibla-accuracy')).toHaveTextContent('Compass accuracy: High');
    await reading(110, 1);
    expect(screen.queryByTestId('qibla-calibrate')).toBeNull();
    await act(async () => void (await jest.advanceTimersByTimeAsync(2000)));
    expect(screen.getByText(en.qibla.calibrate)).toBeTruthy();
    expect(screen.getByText(en.qibla.metal)).toBeTruthy();
    await reading(120, 3);
    expect(screen.queryByTestId('qibla-calibrate')).toBeNull();
  });

  it('says there is no compass when no reading comes, and recovers if one does', async () => {
    fakeTimers();
    savePlace(DHAKA);
    await show();
    await act(async () => void (await jest.advanceTimersByTimeAsync(NO_READING_MS)));
    expect(screen.getByText(en.qibla.noSensor)).toBeTruthy();
    await reading(90);
    expect(screen.queryByTestId('qibla-no-sensor')).toBeNull();
  });

  it('asks for permission only on "Enable compass", then watches', async () => {
    jest.mocked(compassPermission).mockResolvedValue('ask');
    savePlace(DHAKA);
    await show();
    expect(askCompassPermission).not.toHaveBeenCalled();
    expect(watchCompass).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('qibla-enable')));
    expect(askCompassPermission).toHaveBeenCalledTimes(1);
    expect(watchCompass).toHaveBeenCalledTimes(1);
  });

  it('refused for good: the angle stays, with a way to settings', async () => {
    jest.mocked(compassPermission).mockResolvedValue('blocked');
    savePlace(DHAKA);
    await show();
    expect(screen.getByText(en.qibla.permissionDenied)).toBeTruthy();
    expect(screen.getByTestId('qibla-bearing')).toBeTruthy();
    expect(screen.getByTestId('qibla-open-settings')).toBeTruthy();
  });

  it('a failed refresh keeps the place and shows the website’s message', async () => {
    jest.mocked(getOneFix).mockResolvedValue({ kind: 'failed' });
    savePlace(DHAKA);
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('qibla-refresh')));
    expect(screen.getByText(en.qibla.geoFailed)).toBeTruthy();
    expect(screen.getByTestId('qibla-bearing')).toHaveTextContent('Qibla is 278° from true North');
  });

  it('a successful refresh moves the bearing to the new place', async () => {
    jest.mocked(getOneFix).mockResolvedValue({ kind: 'ok', latitude: 51.5074, longitude: -0.1278 });
    savePlace(DHAKA);
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('qibla-refresh')));
    expect(screen.getByTestId('qibla-bearing')).toHaveTextContent('Qibla is 119° from true North');
  });

  it('Android 11 and older: the angle only, no permission read or asked, no compass watch (D34)', async () => {
    jest.mocked(compassSupported).mockReturnValue(false);
    savePlace(DHAKA);
    await show();
    expect(screen.getByText(en.qibla.oldAndroid)).toBeTruthy();
    expect(screen.getByTestId('qibla-bearing')).toHaveTextContent('Qibla is 278° from true North');
    expect(screen.queryByTestId('qibla-enable')).toBeNull();
    expect(screen.queryByTestId('qibla-no-sensor')).toBeNull();
    expect(compassPermission).not.toHaveBeenCalled();
    expect(watchCompass).not.toHaveBeenCalled();
    jest.mocked(compassSupported).mockReturnValue(true);
  });

  it('stops watching when the screen goes', async () => {
    savePlace(DHAKA);
    const view = await show();
    expect(watchCompass).toHaveBeenCalledTimes(1);
    await view.unmount();
    expect(remove).toHaveBeenCalled();
  });
});

describe('Qibla screen source (the website’s T3.2 checks)', () => {
  const strip = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const read = (f: string) =>
    strip(readFileSync(join(__dirname, '..', 'features', 'qibla', f), 'utf8'));
  const screenCode = read('screens/QiblaScreen.tsx');
  const dialCode = read('components/Dial.tsx');

  it('one arch, the Kaaba as SVG, no hex colour, emoji or endless animation', () => {
    expect(screenCode.match(/<ArchHero\b/g)).toHaveLength(1);
    expect(dialCode).toMatch(/KAABA/);
    for (const code of [screenCode, dialCode]) {
      expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code).not.toMatch(/\p{Extended_Pictographic}|—/u);
      expect(code).not.toMatch(/withRepeat/);
    }
  });
});

describe('Qibla strings', () => {
  const DASH_OR_EMOJI = /—|\p{Extended_Pictographic}/u;
  it.each([
    ['en', en.qibla],
    ['bn', bn.qibla],
  ])('%s: every key is present, with no emoji or em dash', (_lang, dict) => {
    expect(Object.keys(dict).sort()).toEqual(Object.keys(en.qibla).sort());
    expect(Object.values(dict).filter((v) => DASH_OR_EMOJI.test(v))).toEqual([]);
  });
});
