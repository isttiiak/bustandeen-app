import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect as mockUseEffect } from 'react';

import * as Haptics from 'expo-haptics';

import { setLang } from '@/features/settings/langStore';
import { FULL_PREDEFINED } from '@/features/zikr/content';
import { zikrSettings } from '@/features/zikr/settings';
import { uiPrefs } from '@/lib/uiPrefs';
import { ZikrCounterScreen } from '@/features/zikr/screens/ZikrCounterScreen';
import { ZikrSettingsScreen } from '@/features/zikr/screens/ZikrSettingsScreen';
import { countsOf, zikrStore } from '@/features/zikr/store';
import { ToastProvider } from '@/ui/Overlays';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports -- the mocked module, for its spies
const keepAwake = require('expo-keep-awake') as {
  activateKeepAwakeAsync: jest.Mock;
  deactivateKeepAwake: jest.Mock;
};

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: mockPush }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));

// The app's store over Node's SQLite with the real migrations (the phone uses SQLCipher).
jest.mock('@/features/zikr/data/sqlite', () => ({
  openZikrDatabase: async () => {
    const helpers = jest.requireActual('../../jest/sqlite');
    return helpers.runner(await helpers.openMigrated());
  },
}));

async function renderCounter() {
  await render(
    <ToastProvider>
      <ZikrCounterScreen />
    </ToastProvider>
  );
  await act(async () => {
    await zikrStore().start();
  });
  // The dial draws once it knows its size.
  await act(async () => {
    await fireEvent(screen.getByTestId('zikr-tap-area'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 400 } },
    });
  });
}

const tap = async () => {
  await fireEvent.press(screen.getByTestId('zikr-tap-area'));
};

describe('Zikr counter screen', () => {
  beforeAll(() => {
    setLang('en');
  });

  it('shows the zikr from the web content and counts on tap', async () => {
    await renderCounter();
    expect(screen.getByText('Subḥāna-llāh')).toBeOnTheScreen();
    expect(
      screen.getByText('Glory be to Allah: praising His perfection above all imperfections')
    ).toBeOnTheScreen();
    for (let i = 0; i < 3; i++) await tap();
    expect(screen.getByText('Today 3')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Today 2')).toBeOnTheScreen();
  });

  it('counts down to a target and marks the set complete', async () => {
    await renderCounter();
    await act(async () => zikrStore().setTarget(33));
    for (let i = 0; i < 32; i++) await tap();
    expect(screen.getByText('1')).toBeOnTheScreen();
    expect(screen.getByText('left')).toBeOnTheScreen();
    await tap();
    expect(screen.getAllByText('33 done, set complete').length).toBeGreaterThan(0);
    await tap();
    expect(screen.getByText('32')).toBeOnTheScreen(); // a new set began
    await act(async () => zikrStore().setTarget(null));
  });

  it('asks before a reset and keeps today’s count', async () => {
    await renderCounter();
    await act(async () => zikrStore().select('Alhamdulillah'));
    for (let i = 0; i < 4; i++) await tap();
    await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('Reset Alhamdulillah counter?')).toBeOnTheScreen();
    expect(
      screen.getByText("The counter goes back to 0. Today's count of 4 stays.")
    ).toBeOnTheScreen();
    const resetButtons = screen.getAllByRole('button', { name: 'Reset' });
    await fireEvent.press(resetButtons[resetButtons.length - 1]!);
    expect(zikrStore().get().rows.Alhamdulillah).toEqual({ count: 4, shown: 0 });
  });

  it('labels the controls for screen readers', async () => {
    await renderCounter();
    expect(screen.getByRole('button', { name: 'Back' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'No target' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Count: / })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /, Change…$/ })).toBeOnTheScreen();
  });

  it('gives a haptic for each kind of action, and none when there is nothing to undo', async () => {
    await renderCounter();
    await act(async () => zikrStore().select('La ilaha illallah'));
    const light = () =>
      (Haptics.impactAsync as jest.Mock).mock.calls.filter((c) => c[0] === 'light').length;
    const medium = () =>
      (Haptics.impactAsync as jest.Mock).mock.calls.filter((c) => c[0] === 'medium').length;
    jest.clearAllMocks();

    // Undo with nothing on the counter: no haptic (doc 06: none for errors), only a nudge.
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();

    for (let i = 0; i < 32; i++) await tap();
    expect(light()).toBeGreaterThanOrEqual(32);
    const mediumBefore = medium();
    await tap(); // the 33rd: milestone without a target, two pulses as on the web
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    expect(medium()).toBe(mediumBefore + 2);

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(Haptics.selectionAsync).toHaveBeenCalled();
  });

  it('marks the moment today first reaches the daily goal of 100', async () => {
    await renderCounter();
    const before = zikrStore().get().todayTotal;
    jest.clearAllMocks();
    for (let i = before; i < 99; i++) await tap();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    await tap(); // the 100th of the day
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(screen.getByText('Daily goal reached')).toBeOnTheScreen();
    jest.clearAllMocks();
    await tap(); // only once a day
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('picks a zikr from My zikr list and opens the library from it', async () => {
    await renderCounter();
    await fireEvent.press(screen.getByTestId('zikr-picker'));
    expect(screen.getByText('My zikr list')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').length).toBeGreaterThanOrEqual(11);
    await fireEvent.press(screen.getByTestId('zikr-option-Durud Ibrahim'));
    expect(zikrStore().get().selected).toBe('Durud Ibrahim');

    await fireEvent.press(screen.getByTestId('zikr-picker'));
    await fireEvent.press(screen.getByTestId('zikr-open-library'));
    expect(mockPush).toHaveBeenCalledWith('/zikr/library');
  });

  it('removes a zikr after a confirm; core zikr are always on', async () => {
    await renderCounter();
    await fireEvent.press(screen.getByTestId('zikr-picker'));
    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getAllByText('Always on')).toHaveLength(6);
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Durud Ibrahim' }));
    expect(screen.getByText('Remove "Durud Ibrahim"?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, remove' }));
    expect(zikrStore().get().list).not.toContain('Durud Ibrahim');
    expect(zikrStore().get().selected).toBe('SubhanAllah');
  });

  describe('long zikr (P5-03)', () => {
    const choose = async (name: string) => {
      await act(async () => {
        zikrStore().addToList(name);
        zikrStore().select(name);
      });
    };

    it('a short zikr shows in full with no "Read in full"; the arch keeps to its lines', async () => {
      await renderCounter();
      await choose('SubhanAllah');
      expect(screen.queryByTestId('zikr-read-full')).toBeNull();
      expect(screen.getByTestId('zikr-arch-arabic').props.numberOfLines).toBe(2);
      expect(screen.getByTestId('zikr-arch-transliteration').props.numberOfLines).toBe(2);
      expect(screen.getByTestId('zikr-arch-meaning').props.numberOfLines).toBe(3);
    });

    it('Ayatul Kursi opens the whole verse, and the dial still counts', async () => {
      await renderCounter();
      await choose('Ayatul Kursi');
      // With the control showing, the dial is still the tap target.
      const before = zikrStore().get().rows['Ayatul Kursi']?.count ?? 0;
      await tap();
      expect(zikrStore().get().rows['Ayatul Kursi']!.count).toBe(before + 1);

      await fireEvent.press(screen.getByRole('button', { name: 'Read in full: Ayatul Kursi' }));
      const arabic = screen.getByTestId('zikr-full-arabic');
      expect(arabic).toHaveTextContent(FULL_PREDEFINED['Ayatul Kursi']!.arabic);
      expect(arabic.props.accessibilityLanguage).toBe('ar');
    });

    it('tapping the zikr text opens it too', async () => {
      await renderCounter();
      await choose('Durud Ibrahim');
      await fireEvent.press(screen.getByTestId('zikr-text'));
      expect(screen.getByTestId('zikr-full-meaning')).toBeOnTheScreen();
    });

    it('a card cut short by its lines gains "Read in full"', async () => {
      await renderCounter();
      await choose('Astaghfirullah');
      expect(screen.queryByTestId('zikr-read-full')).toBeNull();
      await act(async () => {
        await fireEvent(screen.getByTestId('zikr-arch-meaning'), 'textLayout', {
          nativeEvent: { lines: [{ text: 'I seek ' }, { text: 'forgiveness ' }, { text: 'fr…' }] },
        });
      });
      expect(screen.getByTestId('zikr-read-full')).toBeOnTheScreen();
    });
  });

  describe('Zikr settings (P5-04)', () => {
    const openSettings = async () =>
      render(
        <ToastProvider>
          <ZikrSettingsScreen />
        </ToastProvider>
      );

    afterEach(async () => {
      await act(async () => {
        zikrSettings.setMeaningLang('app');
        zikrSettings.setKeepAwake(true);
        uiPrefs.setVibration(true);
      });
      setLang('en');
    });

    it('the gear opens the settings; vibration is the same switch as in More', async () => {
      await renderCounter();
      await fireEvent.press(screen.getByRole('button', { name: 'Zikr settings' }));
      expect(mockPush).toHaveBeenCalledWith('/zikr/settings');
      await openSettings();
      await fireEvent(screen.getByTestId('customize-vibration'), 'valueChange', false);
      expect(uiPrefs.get().vibration).toBe(false);
    });

    it('sets the daily goal and grace days, and refuses an out-of-range number', async () => {
      await openSettings();
      await fireEvent.press(screen.getByTestId('customize-goal'));
      await fireEvent.changeText(screen.getByTestId('goal-input'), '0');
      await fireEvent.press(screen.getByTestId('goal-save'));
      expect(screen.getByText('From 1 to 100000')).toBeOnTheScreen();
      expect(zikrStore().get().goal.dailyTarget).toBe(100);

      await fireEvent.changeText(screen.getByTestId('goal-input'), '');
      await fireEvent.press(screen.getByTestId('goal-300'));
      await fireEvent.press(screen.getByRole('radio', { name: '2' }));
      await fireEvent.press(screen.getByTestId('goal-save'));
      expect(zikrStore().get().goal).toEqual({ dailyTarget: 300, graceDays: 2 });
      expect(screen.getByTestId('customize-goal')).toHaveTextContent(/300/);
      await act(async () => zikrStore().setGoal({ dailyTarget: 100, graceDays: 1 }));
    });

    it('sets the target, and a zikr chosen in the list is the one counted', async () => {
      await openSettings();
      expect(screen.getByTestId('customize-target')).toHaveAccessibleName('Target: No target');
      await fireEvent.press(screen.getByTestId('customize-target'));
      await fireEvent.press(screen.getByRole('radio', { name: '33' }));
      expect(zikrStore().get()).toMatchObject({ targetOn: true, target: 33 });
      expect(screen.getByTestId('customize-target')).toHaveAccessibleName('Target: 33');
      await fireEvent.press(screen.getByTestId('customize-list'));
      await fireEvent.press(screen.getByTestId('zikr-option-Alhamdulillah'));
      expect(zikrStore().get().selected).toBe('Alhamdulillah');
      await act(async () => {
        zikrStore().setTarget(null);
        zikrStore().select('SubhanAllah');
      });
    });

    it('meanings can be in English in a Bangla app', async () => {
      setLang('bn');
      await renderCounter();
      await act(async () => zikrStore().select('SubhanAllah'));
      expect(screen.getByTestId('zikr-arch-meaning')).toHaveTextContent(/আল্লাহর মহিমা/);
      await act(async () => zikrSettings.setMeaningLang('en'));
      expect(screen.getByTestId('zikr-arch-meaning')).toHaveTextContent(
        'Glory be to Allah: praising His perfection above all imperfections'
      );
    });

    it('keeps the screen on while open, unless turned off', async () => {
      keepAwake.activateKeepAwakeAsync.mockClear();
      await renderCounter();
      expect(keepAwake.activateKeepAwakeAsync).toHaveBeenCalledWith('zikr-counter');
      await act(async () => zikrSettings.setKeepAwake(false));
      expect(keepAwake.deactivateKeepAwake).toHaveBeenCalledWith('zikr-counter');
      keepAwake.activateKeepAwakeAsync.mockClear();
      await renderCounter();
      expect(keepAwake.activateKeepAwakeAsync).not.toHaveBeenCalled();
    });
  });

  describe('full-screen mode (P5-05)', () => {
    const today = () => countsOf(zikrStore().get(), 'SubhanAllah').count;
    const openFocus = async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Count in full screen' }));
      await act(async () => {
        await fireEvent(screen.getByTestId('zikr-focus-tap-area'), 'layout', {
          nativeEvent: { layout: { width: 360, height: 600 } },
        });
      });
    };

    it('counts into the same store as the dial, and undo takes one back', async () => {
      await renderCounter();
      await act(async () => zikrStore().select('SubhanAllah'));
      const before = today();
      await tap();
      await openFocus();
      for (let i = 0; i < 5; i++) await fireEvent.press(screen.getByTestId('zikr-focus-tap-area'));
      expect(today()).toBe(before + 6);
      await fireEvent.press(screen.getByTestId('zikr-focus-undo'));
      expect(today()).toBe(before + 5);
    });

    it('leaving by the control or by back keeps the count', async () => {
      await renderCounter();
      await act(async () => zikrStore().select('SubhanAllah'));
      const before = today();
      await openFocus();
      await fireEvent.press(screen.getByTestId('zikr-focus-tap-area'));
      await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
      expect(screen.queryByTestId('zikr-focus')).toBeNull();
      await openFocus();
      await fireEvent.press(screen.getByTestId('zikr-focus-tap-area'));
      // Android back: the modal's request to close.
      await fireEvent(screen.getByTestId('zikr-focus-modal'), 'requestClose');
      expect(screen.queryByTestId('zikr-focus')).toBeNull();
      expect(today()).toBe(before + 2);
    });

    it('a completed set plays its success haptic once, not again on leaving', async () => {
      await renderCounter();
      await act(async () => zikrStore().select('SubhanAllah'));
      await act(async () => zikrStore().setTarget(33));
      await openFocus();
      const success = () =>
        (Haptics.notificationAsync as jest.Mock).mock.calls.filter((c) => c[0] === 'success')
          .length;
      jest.clearAllMocks();
      for (let i = 0; i < 33; i++) await fireEvent.press(screen.getByTestId('zikr-focus-tap-area'));
      expect(success()).toBe(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
      expect(success()).toBe(1);
      expect(screen.queryByText('33 done, set complete')).toBeNull();
      await act(async () => zikrStore().setTarget(null));
    });
  });
});
