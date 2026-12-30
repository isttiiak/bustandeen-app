import { useState, type ReactNode } from 'react';
import {
  Pressable,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptic, type HapticKind } from './haptics';
import { duration, springSoft, useReduceMotion } from './motion';
import { pressedShadow, useElevation } from './raised';

export interface PressableScaleProps {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  /** Haptic on press; `false` for none. Default is a light tick. */
  haptic?: HapticKind | false;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  testID?: string;
  /** Classes for the visible surface (the part that scales). */
  className?: string;
  /** The surface's shadow, which has no class. */
  shadow?: ViewStyle;
  /** Classes for the outer hit area, e.g. `flex-1` for a child of a row. */
  containerClassName?: string;
  children?: ReactNode;
  hitSlop?: number;
}

/**
 * The press feedback every tappable surface shares: a quick scale-down with a soft return, a haptic
 * on press, and a fade instead of scaling when reduce motion is on (docs/06 sections 0 and 7). A surface with
 * rounded corners also goes 8% toward the ink, and its shadow falls to the page.
 * Visuals live on the inner view so the whole surface scales; the outer Pressable is the hit area.
 */
export function PressableScale({
  onPress,
  onLongPress,
  disabled,
  haptic: kind = 'tick',
  accessibilityState,
  className,
  shadow,
  containerClassName,
  children,
  hitSlop,
  ...a11y
}: PressableScaleProps) {
  const pressed = useSharedValue(0);
  const reduce = useReduceMotion();
  const elevation = useElevation();
  const [down, setDown] = useState(false);
  const corners = className?.match(/(?:^|\s)(rounded-\S+)/)?.[1];

  const style = useAnimatedStyle(() => ({
    transform: reduce ? [] : [{ scale: 1 - 0.03 * pressed.get() }],
    // A disabled control is dimmed here: this style would override an opacity class on the surface.
    opacity: disabled ? 0.5 : reduce ? 1 - 0.25 * pressed.get() : 1,
  }));

  return (
    <Pressable
      className={containerClassName}
      accessible
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      onPressIn={() => {
        if (shadow || corners) setDown(true);
        pressed.set(withTiming(1, { duration: duration.fast / 2 }));
      }}
      onPressOut={() => {
        if (shadow || corners) setDown(false);
        pressed.set(
          reduce ? withTiming(0, { duration: duration.fast }) : withSpring(0, springSoft)
        );
      }}
      onPress={() => {
        if (kind) haptic(kind);
        onPress?.();
      }}
      onLongPress={onLongPress}
      {...a11y}
    >
      <Animated.View
        className={className}
        style={[down ? pressedShadow(shadow, elevation) : shadow, style]}
      >
        {/* Only while it is pressed, so a list of rows carries nothing extra. */}
        {down && corners ? (
          <View
            pointerEvents="none"
            className={`absolute inset-0 bg-ink ${corners}`}
            style={{ opacity: 0.08 }}
            testID="pressed-veil"
          />
        ) : null}
        {children}
      </Animated.View>
    </Pressable>
  );
}
