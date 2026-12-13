import { countHaptic } from '@/features/zikr/logic/haptics';
import { haptic, hapticPulses, setHapticsEnabled } from '@/ui/haptics';
import * as Haptics from 'expo-haptics';

// P5-06: which count gets which haptic (web pages/ZikrCounter.tsx onIncrement), and none when vibration is off.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const plain = { targetOn: false, setDone: false, goalReached: false };

describe('zikr count haptics map', () => {
  it('without a target: a tick, and 2, 3, 4 pulses at 33, 66, 99', () => {
    expect(countHaptic({ ...plain, after: 1 })).toEqual({ kind: 'tick' });
    expect(countHaptic({ ...plain, after: 32 })).toEqual({ kind: 'tick' });
    expect(countHaptic({ ...plain, after: 33 })).toEqual({ kind: 'milestone', pulses: 2 });
    expect(countHaptic({ ...plain, after: 66 })).toEqual({ kind: 'milestone', pulses: 3 });
    expect(countHaptic({ ...plain, after: 99 })).toEqual({ kind: 'milestone', pulses: 4 });
    expect(countHaptic({ ...plain, after: 132 })).toEqual({ kind: 'milestone', pulses: 3 });
    expect(countHaptic({ ...plain, after: 165 })).toEqual({ kind: 'milestone', pulses: 2 });
    expect(countHaptic({ ...plain, after: 198 })).toEqual({ kind: 'milestone', pulses: 4 });
  });

  it('with a target: only the end of a set is marked, and it replaces the tick', () => {
    const target = { ...plain, targetOn: true };
    expect(countHaptic({ ...target, after: 33 })).toEqual({ kind: 'tick' });
    expect(countHaptic({ ...target, after: 99 })).toEqual({ kind: 'tick' });
    expect(countHaptic({ ...target, after: 100, setDone: true })).toEqual({ kind: 'success' });
  });

  it('reaching the daily goal is a success, even on a milestone', () => {
    expect(countHaptic({ ...plain, after: 99, goalReached: true })).toEqual({ kind: 'success' });
  });
});

describe('haptic output', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.useRealTimers();
    setHapticsEnabled(true);
  });

  it('a pulse run plays every pulse without waiting on the motor', () => {
    hapticPulses('medium', 4);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(400);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(4);
  });

  it('nothing at all when vibration is off', () => {
    setHapticsEnabled(false);
    haptic('tick');
    haptic('success');
    hapticPulses('medium', 4);
    jest.advanceTimersByTime(400);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
