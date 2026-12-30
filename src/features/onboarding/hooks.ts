import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { haptic } from '@/ui/haptics';

import { DAY_AT, DAY_FROM, DAY_TO, featureAt, FEATURES, MS_PER_PART } from './logic/day';
import type { Step } from './logic/flow';

/** After a finger lets go, the day waits this long and then passes on by itself. */
const HOLD_MS = 3000;
const TRAVEL_MS = 1100;
/** A tap on the card moves the sun on to the next part of the day. */
const STEP_MS = 350;
const WHOLE_DAY = DAY_TO - DAY_FROM;

/** A screen reader would read the words again and again if the day passed by itself. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setOn);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}

/**
 * Where the sun and the moon stand. On the day page the day passes by itself at one steady speed, again and again; a finger
 * moves it. On every other page it travels to that page's time of the day and stays.
 */
export function useGardenDay(step: Step, still: boolean, width: number) {
  const reader = useScreenReader();
  const day = useSharedValue(still ? DAY_AT[step] : DAY_FROM);
  const start = useSharedValue(0);
  const [part, setPart] = useState(0);
  const passing = step === 'day';

  useAnimatedReaction(
    () => featureAt(day.get()),
    (now, before) => {
      if (now !== before) runOnJS(setPart)(now);
    }
  );

  const run = useCallback(
    (wait: number) => {
      const left = (DAY_TO - day.get()) * MS_PER_PART;
      day.set(
        withDelay(
          wait,
          withSequence(
            withTiming(DAY_TO, { duration: Math.max(0, left), easing: Easing.linear }),
            withRepeat(
              withSequence(
                withTiming(DAY_FROM, { duration: 0 }),
                withTiming(DAY_TO, { duration: WHOLE_DAY * MS_PER_PART, easing: Easing.linear })
              ),
              -1
            )
          )
        )
      );
    },
    [day]
  );

  useEffect(() => {
    if (!passing) {
      day.set(
        still
          ? DAY_AT[step]
          : withTiming(DAY_AT[step], { duration: TRAVEL_MS, easing: Easing.inOut(Easing.cubic) })
      );
      return;
    }
    if (reader) {
      cancelAnimation(day);
      day.set(DAY_AT.day);
      return;
    }
    if (!still) {
      run(0);
      return () => cancelAnimation(day);
    }
    // Reduce animations: from one part of the day to the next, without travel.
    day.set(DAY_AT.day);
    const id = setInterval(() => {
      day.set(((featureAt(day.get()) + 1) % FEATURES.length) + 0.25);
    }, MS_PER_PART);
    return () => clearInterval(id);
  }, [passing, step, still, reader, day, run]);

  const pan = Gesture.Pan()
    .enabled(passing && !still)
    .activeOffsetX([-8, 8])
    .onStart(() => {
      cancelAnimation(day);
      start.set(day.get());
    })
    .onUpdate((e) => {
      const next = start.get() + (e.translationX / Math.max(1, width)) * 4;
      day.set(Math.max(DAY_FROM, Math.min(DAY_TO, next)));
    })
    .onFinalize((_e, moved) => {
      if (moved) runOnJS(run)(HOLD_MS);
    });

  /** One part of the day on or back: a tap on the card, or a screen reader. By itself it goes on after a while. */
  const move = (by: 1 | -1) => {
    haptic('select');
    const next = (part + by + FEATURES.length) % FEATURES.length;
    // The card answers at once, also to quick taps; the sun follows.
    setPart(next);
    cancelAnimation(day);
    if (still || reader) {
      day.set(next + 0.25);
      return;
    }
    const there = withTiming(
      next + 0.25,
      { duration: STEP_MS, easing: Easing.inOut(Easing.cubic) },
      (done) => {
        if (done) runOnJS(run)(HOLD_MS);
      }
    );
    // After the last part the night ends and the next day begins; the sun never runs back over the whole day.
    day.set(
      by === 1 && next === 0
        ? withSequence(
            withTiming(DAY_TO, { duration: STEP_MS }),
            withTiming(DAY_FROM, { duration: 0 }),
            there
          )
        : there
    );
  };

  return { day, part, pan, move };
}
