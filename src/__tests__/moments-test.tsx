import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect as mockUseEffect } from 'react';
import { Text } from 'react-native';

import { useOwnRoll } from '@/features/moments/hooks';
import { createOwnActions, ownActions } from '@/features/moments/ownActions';
import { hasLanded, momentOf, momentOfMark } from '@/features/salat/logic/moments';
import { forgetAccountPrefs, PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';
import { uiPrefs } from '@/lib/uiPrefs';
import { CardLight, DrawnCheck, outline, RollingNumber } from '@/ui/Moments';

let mockLeave: () => void = () => undefined;
let mockFocus: () => void = () => undefined;
jest.mock('expo-router', () => ({
  useFocusEffect: (run: () => (() => void) | undefined) =>
    mockUseEffect(() => {
      mockFocus = () => (mockLeave = run() ?? (() => undefined));
      mockFocus();
      return () => mockLeave();
    }, [run]),
}));

function memory(): PrefStore {
  const saved = new Map<string, string>();
  return {
    getString: (k) => saved.get(k),
    setString: (k, v) => void saved.set(k, v),
    remove: (k) => void saved.delete(k),
  };
}

describe('which light a tap gives', () => {
  it('Done plays, and the last of the five plays the light of all five', () => {
    expect(momentOf('pending', 'completed', false)).toEqual({
      kind: 'done',
      all: false,
      counts: true,
    });
    expect(momentOf('missed', 'completed', true)).toEqual({
      kind: 'done',
      all: true,
      counts: true,
    });
  });
  it('a Kaza put right as Done was already one of the five: no light of all five', () => {
    expect(momentOf('kaza', 'completed', true)).toEqual({
      kind: 'done',
      all: false,
      counts: false,
    });
  });
  it('Kaza is quiet, also as the fifth', () => {
    expect(momentOf('pending', 'kaza', true)).toEqual({ kind: 'kaza', all: false, counts: true });
  });
  it('Miss has none, nor has taking a Miss back, nor the same mark again', () => {
    expect(momentOf('pending', 'missed', false)).toBeNull();
    expect(momentOf('completed', 'missed', true)).toBeNull();
    expect(momentOf('missed', 'pending', false)).toBeNull();
    expect(momentOf('completed', 'completed', true)).toBeNull();
  });
  it('a mark taken back fades', () => {
    expect(momentOf('completed', 'pending', true)?.kind).toBe('undo');
    expect(momentOfMark(undefined, { prayer: 'asr', status: 'pending' }, false)).toBeNull();
  });
  it('waits until the page shows what was tapped', () => {
    expect(hasLanded('done', 'open')).toBe(false);
    expect(hasLanded('done', 'done')).toBe(true);
    expect(hasLanded('undo', 'done')).toBe(false);
    expect(hasLanded('undo', 'open')).toBe(true);
  });
});

describe('the light of a goal', () => {
  it('is given once a day, also after an app kill, and again the next day', () => {
    const prefs = memory();
    const own = createOwnActions(prefs);
    expect(own.takeGoal('zikr', null, '2026-12-21')).toBe(false); // nothing was reached
    own.goalReached('zikr', null, '2026-12-21');
    expect(own.takeGoal('zikr', null, '2026-12-21')).toBe(true);
    expect(own.takeGoal('zikr', null, '2026-12-21')).toBe(false);
    const again = createOwnActions(prefs);
    again.goalReached('zikr', null, '2026-12-21');
    expect(again.takeGoal('zikr', null, '2026-12-21')).toBe(false);
    again.goalReached('quran', null, '2026-12-21');
    expect(again.takeGoal('quran', null, '2026-12-21')).toBe(true);
    again.goalReached('zikr', null, '2026-12-22');
    expect(again.takeGoal('zikr', null, '2026-12-22')).toBe(true);
  });
  it('is not kept for another day or another account', () => {
    const own = createOwnActions(memory());
    own.goalReached('zikr', 'u1', '2026-12-21');
    expect(own.takeGoal('zikr', 'u1', '2026-12-22')).toBe(false);
    own.goalReached('zikr', 'u1', '2026-12-22');
    expect(own.takeGoal('zikr', 'u2', '2026-12-22')).toBe(false);
  });
  it('waits when Android closes the app: the same day, the same account, once', () => {
    const prefs = memory();
    createOwnActions(prefs).goalReached('zikr', 'u1', '2026-12-21');
    createOwnActions(prefs).goalReached('quran', 'u1', '2026-12-21');
    const later = createOwnActions(prefs);
    expect(later.takeGoal('zikr', null, '2026-12-21')).toBe(false); // the account is not known yet
    expect(later.takeGoal('zikr', 'u2', '2026-12-21')).toBe(false);
    expect(later.takeGoal('zikr', 'u1', '2026-12-22')).toBe(false);
    expect(later.takeGoal('zikr', 'u1', '2026-12-21')).toBe(true); // none of that used it up
    expect(createOwnActions(prefs).takeGoal('zikr', 'u1', '2026-12-21')).toBe(false);
    expect(createOwnActions(prefs).takeGoal('quran', 'u1', '2026-12-21')).toBe(true);
  });
  it('on a Rayhanah day or in discreet mode: right after her own reading, never by itself on opening the app', () => {
    const prefs = memory();
    const own = createOwnActions(prefs);
    own.goalReached('quran', 'u1', '2026-12-21');
    expect(createOwnActions(prefs).takeGoal('quran', 'u1', '2026-12-21', true)).toBe(false);
    expect(own.takeGoal('quran', 'u1', '2026-12-21', true)).toBe(true);
  });
  it('a goal that is lost again, or was shown where it was reached, has no light later', () => {
    const own = createOwnActions(memory());
    own.goalReached('salat', 'u1', '2026-12-21');
    own.goalLost('salat', 'u1', '2026-12-21');
    expect(own.takeGoal('salat', 'u1', '2026-12-21')).toBe(false);
    own.goalReached('salat', 'u1', '2026-12-21');
    own.goalLost('salat', 'u1', '2026-12-20'); // a mark on another day
    expect(own.takeGoal('salat', 'u1', '2026-12-21')).toBe(true);
    own.goalShown('salat', 'u1', '2026-12-22');
    own.goalReached('salat', 'u1', '2026-12-22');
    expect(own.takeGoal('salat', 'u1', '2026-12-22')).toBe(false);
  });
  it('leaves with the account', () => {
    prefStore.remove(PREF_KEYS.goalLight);
    createOwnActions(prefStore).goalReached('zikr', 'u1', '2026-12-21');
    forgetAccountPrefs('u1');
    expect(createOwnActions(prefStore).takeGoal('zikr', 'u1', '2026-12-21')).toBe(false);
  });
  it('a broken saved value is no reason to fail', () => {
    const prefs = memory();
    prefs.setString(PREF_KEYS.goalLight, '{');
    const own = createOwnActions(prefs);
    own.goalReached('quran', 'u1', '2026-12-21');
    expect(own.takeGoal('quran', 'u1', '2026-12-21')).toBe(true);
  });
});

describe('a number that rolls', () => {
  let set: (n: number) => void;
  function Probe({ value }: { value: number }) {
    const roll = useOwnRoll('zikr', value);
    return <Text testID="roll">{`${roll.from ?? '-'}>${roll.shown}#${roll.playKey}`}</Text>;
  }
  const says = () => screen.getByTestId('roll').props.children as string;
  const open = async () => {
    await render(<Probe value={5} />);
    set = (n) => void screen.rerender(<Probe value={n} />);
  };

  it('rolls once for what the person did on another page, from what was last seen here', async () => {
    await open();
    expect(says()).toBe('->5#0');
    await act(async () => mockLeave());
    for (const n of [6, 7, 8]) {
      await act(async () => void ownActions.note('zikr'));
      await act(async () => set(n));
    }
    expect(says()).toBe('->5#0'); // the page is behind: it waits
    await act(async () => mockFocus());
    expect(says()).toBe('5>8#1');
  });
  it('a change that is not their own, and one that was not saved, do not roll', async () => {
    await open();
    await act(async () => set(9));
    expect(says()).toBe('->9#1');
    await act(async () => ownActions.note('zikr')());
    await act(async () => set(10));
    expect(says()).toBe('->10#2');
  });
});

describe('the parts', () => {
  afterEach(async () => {
    await screen.unmount();
    uiPrefs.setReduceMotion('auto');
  });
  const seen = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true }) !== null;
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 150 } } };

  it('a check that was there already is not drawn again', async () => {
    await render(<DrawnCheck />);
    expect(seen('drawn-check')).toBe(false);
    await screen.rerender(<DrawnCheck animate />);
    expect(seen('drawn-check')).toBe(false); // it was already on the page
    await screen.unmount();
    await render(<DrawnCheck animate />);
    expect(seen('drawn-check')).toBe(true);
  });
  it('the light catches no tap and is not read out', async () => {
    await render(<CardLight />);
    const light = screen.getByTestId('card-light', { includeHiddenElements: true });
    expect(light.props.pointerEvents).toBe('none');
    expect(light.props.importantForAccessibility).toBe('no-hide-descendants');
    await fireEvent(light, 'layout', layout);
    expect(seen('card-light')).toBe(true);
  });
  it('with reduce animations there is no light, no pen and no roll', async () => {
    uiPrefs.setReduceMotion('on');
    await render(
      <>
        <CardLight />
        <DrawnCheck animate />
        <RollingNumber text="8" from="5" playKey={1} />
      </>
    );
    expect(seen('card-light') || seen('drawn-check')).toBe(false);
    expect(screen.queryByText('5', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('8')).toBeTruthy();
  });
});

it('the line is as long as the card is round', () => {
  // A 300 by 150 card, line 2.5 wide: a rectangle of 297.5 by 147.5 with corners of 18.75.
  const { length, d } = outline(300, 150, 'card');
  expect(length).toBeCloseTo(2 * (297.5 + 147.5) - 8 * 18.75 + 2 * Math.PI * 18.75);
  expect(d.startsWith('M 20 1.25')).toBe(true);
  // An arch's top is a true half circle: no straight part.
  expect(outline(340, 400, 'arch').d).toMatch(/^M 170 1.25 L 170 1.25 A 168.75/);
});
