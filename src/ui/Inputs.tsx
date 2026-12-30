import { useState } from 'react';
import {
  I18nManager,
  Pressable,
  Switch as RNSwitch,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';

import { haptic } from './haptics';
import { useChosen } from './chosen';
import { duration, easeOut, useReduceMotion } from './motion';
import { pickedBox, PickedMark, usePickedShadow } from './Picked';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

/** A chosen / not chosen tile (Settings, pickers). `multi` makes it a checkbox, else a radio. */
export function Option({
  label,
  description,
  selected,
  onPress,
  multi,
  testID,
}: {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  multi?: boolean;
  testID?: string;
}) {
  const pickedShadow = usePickedShadow();
  return (
    <PressableScale
      shadow={pickedShadow(selected)}
      haptic="select"
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={description ? `${label}, ${description}` : label}
      testID={testID}
      className={`min-h-tap flex-row items-center gap-3 rounded-control p-3 ${pickedBox(selected)}`}
    >
      <View className="flex-1">
        <Text weight={selected ? 'bold' : 'medium'}>{label}</Text>
        {description ? (
          <Text variant="small" tone="muted">
            {description}
          </Text>
        ) : null}
      </View>
      <PickedMark on={selected} multi={multi} />
    </PressableScale>
  );
}

/** A small pill: a filter, a tag, a status. Selectable when `onPress` is given. */
export function Chip({
  label,
  selected,
  onPress,
  testID,
  maxScale,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
  /** Where the chip has little width (`LABEL_MAX_SCALE`). */
  maxScale?: number;
}) {
  const chosen = useChosen()('emerald');
  const classes = `min-h-8 flex-row items-center rounded-full border px-3 py-1 ${
    selected ? chosen.box : onPress ? 'border-edge bg-deep' : 'border-border bg-surface/50'
  }`;
  const text = (
    <Text
      tight
      variant="small"
      weight={selected ? 'bold' : 'medium'}
      tone={selected ? chosen.text : 'ink'}
      {...(maxScale ? { maxFontSizeMultiplier: maxScale } : null)}
    >
      {label}
    </Text>
  );
  if (!onPress) {
    return (
      <View className={classes} testID={testID}>
        {text}
      </View>
    );
  }
  return (
    <PressableScale
      haptic="select"
      // The pill is about 30 dp tall; 10 dp above and below makes the touch area 48 dp.
      hitSlop={10}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      testID={testID}
      className={classes}
    >
      {text}
    </PressableScale>
  );
}

export interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

/** A row of exclusive choices with a thumb that slides to the chosen one. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  testID,
}: SegmentedProps<T>) {
  const [width, setWidth] = useState(0);
  const reduce = useReduceMotion();
  // With large system text, four or more labels no longer fit side by side and would break inside
  // words, so they stack (the chosen one is filled instead of a sliding thumb).
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3 && options.length > 3;
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const segment = width > 0 ? (width - 8) / options.length : 0;
  const sign = I18nManager.isRTL ? -1 : 1;

  const thumb = useAnimatedStyle(() => ({
    width: segment,
    transform: [
      {
        translateX: reduce
          ? sign * index * segment
          : withTiming(sign * index * segment, { duration: duration.base, easing: easeOut }),
      },
    ],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      testID={testID}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      className={`rounded-control border border-edge bg-surface/50 p-1 ${stacked ? 'gap-1' : 'flex-row'}`}
    >
      {segment > 0 && !stacked ? (
        <Animated.View
          pointerEvents="none"
          className="absolute bottom-1 start-1 top-1 rounded-[8px] border border-emerald bg-emerald-dim"
          style={thumb}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            haptic={false}
            onPress={() => {
              if (!on) {
                haptic('select');
                onChange(o.value);
              }
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            accessibilityLabel={o.label}
            containerClassName={stacked ? undefined : 'flex-1'}
            className={`min-h-tap items-center justify-center rounded-[8px] px-1 ${stacked ? (on ? 'border border-emerald bg-emerald-dim' : '') : 'flex-1'}`}
          >
            <Text
              tight
              variant="small"
              weight="bold"
              tone={on ? 'onColor' : 'muted'}
              className="text-center"
            >
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** The platform switch, coloured from the theme, with a haptic tick. */
export function Switch({
  value,
  onValueChange,
  label,
  disabled = false,
  testID,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Required: names what the switch controls for screen readers. */
  label: string;
  /** While a change is being saved, for example. */
  disabled?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  // The bare Android switch is about 47x27 dp and ignores size styles, so a 48 dp box owns the tap
  // and the screen-reader role (doc 06 section 4); the native switch inside only draws the state.
  return (
    <Pressable
      onPress={() => {
        haptic('select');
        onValueChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={label}
      testID={testID}
      className={`min-h-tap min-w-tap items-center justify-center ${disabled ? 'opacity-50' : ''}`}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <RNSwitch
          value={value}
          trackColor={{ false: theme.color('edge'), true: theme.color('emerald') }}
          thumbColor={theme.color('on-color')}
          ios_backgroundColor={theme.color('edge')}
        />
      </View>
    </Pressable>
  );
}
