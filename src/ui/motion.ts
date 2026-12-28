import { createElement, useEffect, type ComponentProps } from 'react';
import Animated, {
  Easing,
  ReduceMotion,
  ReducedMotionConfig,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { effectiveReduceMotion, useUiPrefs } from '@/lib/uiPrefs';

// Motion rules (docs/06-UI-DESIGN.md sections 0 and 7): quiet, 150-250 ms, ease-out, used to explain
// a change. "Reduce animations" in Settings (web pref `bustandeen_reduce_motion`: Auto follows the
// phone, On always, Off never) replaces movement with short fades.

export const duration = { fast: 150, base: 220, slow: 320 } as const;
export const easeOut = Easing.out(Easing.cubic);
export const springSoft = { damping: 20, stiffness: 220, mass: 0.9 } as const;

/** True when movement and scaling should be replaced by fades or nothing. */
export function useReduceMotion(): boolean {
  const phone = useReducedMotion();
  return effectiveReduceMotion(useUiPrefs().reduceMotion, phone);
}

/**
 * Mount once at the root. Reanimated also checks the phone setting inside each animation; this makes
 * every animation follow the app's choice instead (On: none, Off: all, Auto: the phone).
 */
export function MotionPreference() {
  const mode = useUiPrefs().reduceMotion;
  return createElement(ReducedMotionConfig, {
    mode:
      mode === 'on'
        ? ReduceMotion.Always
        : mode === 'off'
          ? ReduceMotion.Never
          : ReduceMotion.System,
  });
}

/** How far a block rises on its way in. */
const RISE = 14;

/**
 * The n-th block of a screen settles into place with a short staggered rise. It is never hidden: Reanimated's `entering`
 * draws a view at opacity 0 until its animation runs, and on a busy phone whole cards stayed blank until then (real phone,
 * 2026-12-28). With reduce motion it does not move.
 */
export function Rise({
  index = 0,
  ...props
}: Omit<ComponentProps<typeof Animated.View>, 'entering' | 'style'> & { index?: number }) {
  const reduce = useReduceMotion();
  const y = useSharedValue(reduce ? 0 : RISE);
  useEffect(() => {
    y.set(
      reduce
        ? 0
        : withDelay(index * 40, withTiming(0, { duration: duration.slow, easing: easeOut }))
    );
  }, [index, reduce, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return createElement(Animated.View, { ...props, style });
}
