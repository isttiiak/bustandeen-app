import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useWindowDimensions, View, type FlatList } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { haptic } from './haptics';
import { Icon } from './Icon';
import { useReduceMotion } from './motion';
import { PressableScale } from './PressableScale';
import { useRaised } from './raised';
import { LABEL_MAX_SCALE, Text } from './Text';

export interface WheelDay {
  /** The narrow weekday ("T"), or "Today". */
  top: string;
  /** The day of the month, in the person's digits. */
  number: string;
  /** The colour class of the dot under it. */
  dot: string;
  label: string;
  hint?: string;
}

/** The width of one day. */
const STEP = 54;
/** The page's space at both sides, for the first drawing; the real width is measured. */
const PAGE_PADDING = 32;

/** A day on the wheel: smaller, turned away and fainter, the farther it is from the middle. */
function OnWheel({
  index,
  x,
  still,
  children,
}: {
  index: number;
  x: SharedValue<number>;
  still: boolean;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    // Positive: older than the day in the middle, so to the left of it.
    const away = index - x.value / STEP;
    const far = Math.abs(away);
    const opacity = interpolate(far, [0, 1, 2, 3.5], [1, 0.8, 0.5, 0.12], Extrapolation.CLAMP);
    if (still) return { opacity };
    return {
      opacity,
      transform: [
        { perspective: 500 },
        { rotateY: `${interpolate(away, [-3.5, 0, 3.5], [55, 0, -55], Extrapolation.CLAMP)}deg` },
        { scale: interpolate(far, [0, 1, 3.5], [1.14, 0.92, 0.74], Extrapolation.CLAMP) },
      ],
    };
  });
  return <Animated.View style={[{ width: STEP }, style]}>{children}</Animated.View>;
}

/** One day to turn to. Kept as it is while its own words stay the same: a new day in the middle draws the page again, and
 *  drawing every day of the wheel with it held the page up. So its props are plain values. */
const WheelCell = memo(function WheelCell({
  date,
  index,
  x,
  still,
  isToday,
  selected,
  top,
  number,
  dot,
  label,
  hint,
  onPick,
  testID,
}: WheelDay & {
  date: string;
  index: number;
  x: SharedValue<number>;
  still: boolean;
  isToday: boolean;
  selected: boolean;
  /** Must stay the same function. */
  onPick: (date: string) => void;
  testID?: string;
}) {
  return (
    <OnWheel index={index} x={x} still={still}>
      <PressableScale
        haptic="select"
        onPress={() => onPick(date)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        accessibilityHint={hint}
        className="min-h-[60px] items-center justify-center gap-1 py-1.5"
        testID={testID}
      >
        <Text
          variant="caption"
          weight="bold"
          tone={isToday ? 'emerald' : 'muted'}
          tight
          numberOfLines={1}
          maxFontSizeMultiplier={LABEL_MAX_SCALE}
        >
          {top}
        </Text>
        <Text
          variant="body"
          weight="bold"
          tone={isToday ? 'emerald' : 'ink'}
          tight
          tabular
          maxFontSizeMultiplier={LABEL_MAX_SCALE}
        >
          {number}
        </Text>
        <View className={`h-2 w-2 rounded-full ${dot}`} />
      </PressableScale>
    </OnWheel>
  );
});

/** The days that have not come: faint, with a lock, and only to be seen. They turn with the wheel, which stops at its newest day. */
function DaysAhead({
  days,
  day,
  x,
  start,
  still,
}: {
  days: readonly string[];
  day: (date: string) => WheelDay;
  x: SharedValue<number>;
  start: number;
  still: boolean;
}) {
  const turn = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      pointerEvents="none"
      className="absolute inset-0 overflow-hidden"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="days-ahead"
    >
      <Animated.View style={[{ flexDirection: 'row', paddingTop: 6, marginStart: start }, turn]}>
        {days.map((d, i) => {
          const shown = day(d);
          return (
            <OnWheel key={d} index={-i - 1} x={x} still={still}>
              <View className="min-h-[60px] items-center justify-center gap-1 py-1.5">
                <Text
                  variant="caption"
                  weight="bold"
                  tone="muted"
                  tight
                  numberOfLines={1}
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                >
                  {shown.top}
                </Text>
                <Text
                  variant="body"
                  weight="bold"
                  tone="muted"
                  tight
                  tabular
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                >
                  {shown.number}
                </Text>
                <View className="h-2 items-center justify-center">
                  <Icon name="lock" size={11} />
                </View>
              </View>
            </OnWheel>
          );
        })}
      </Animated.View>
    </View>
  );
}

/**
 * Days as a wheel, with a dot each: the day in the middle is the one shown. A faint tick a day, a firmer one where it stops
 * (owner's phone tests, 2026-12-28 to 2026-12-30). The list is inverted, so it opens at its newest end.
 */
export function DayWheel({
  dates,
  ahead = [],
  shift = 0,
  selected,
  today,
  day,
  onPick,
  testID,
  dayTestID,
}: {
  /** Oldest first. */
  dates: readonly string[];
  /** The days after them, the next one first: they fill the empty side and cannot be opened (owner, 2026-12-30). */
  ahead?: readonly string[];
  /** How far the chosen day stands past the middle, towards the end: half the width of what stands beside the wheel. */
  shift?: number;
  selected: string;
  today: string;
  /** What a day shows. Asked only for the days on screen: a year of them would be slow to write out. */
  day: (date: string) => WheelDay;
  onPick: (date: string) => void;
  testID?: string;
  dayTestID?: (date: string) => string;
}) {
  const reduce = useReduceMotion();
  const raised = useRaised();
  const glow = useRaised('emerald');
  const lift = {
    boxShadow: `${String(raised.shadow.boxShadow)}, ${String(glow.shadow.boxShadow)}`,
  };
  const list = useRef<FlatList<string>>(null);
  const screen = useWindowDimensions();
  /** `at`: the day in the middle when the width was measured. */
  const [{ width, at: opensAt }, setSize] = useState({
    // What stands beside the wheel takes twice the shift; a wrong guess would show the days off the middle at first.
    width: screen.width - PAGE_PADDING - 2 * shift,
    at: -1,
  });
  const newestFirst = [...dates].reverse();
  const index = newestFirst.indexOf(selected);
  const [first] = useState(Math.max(0, index));
  const from = opensAt < 0 ? first : opensAt;
  /** So that the first and the last day can stand in the middle too. */
  const side = Math.max(0, (width - STEP) / 2);
  /** The space after the newest day and before the oldest. */
  const [after, before] = [side - shift, side + shift];

  const x = useSharedValue(first * STEP);
  const passed = useSharedValue(first);
  /** Turned by the person, until it stops. */
  const byHand = useSharedValue(false);
  /** The finger is still on it. */
  const held = useSharedValue(false);

  // A day that was tapped, or opened from the calendar or a kaza date, turns to the middle.
  const middle = useRef(first);
  useEffect(() => {
    if (index < 0 || index === middle.current) return;
    middle.current = index;
    passed.set(index);
    list.current?.scrollToOffset({ offset: index * STEP, animated: !reduce });
  }, [index, reduce, passed]);

  const latestPick = useRef(onPick);
  useEffect(() => {
    latestPick.current = onPick;
  }, [onPick]);
  const pickDay = useCallback((date: string) => latestPick.current(date), []);

  const tick = () => haptic('scroll');
  /** The day in the middle is the one shown. */
  const openAt = (offset: number) => {
    const at = Math.min(newestFirst.length - 1, Math.max(0, Math.round(offset / STEP)));
    const date = newestFirst[at];
    middle.current = at;
    if (!date || date === selected) return;
    haptic('select');
    onPick(date);
  };
  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      byHand.set(true);
      held.set(true);
    },
    onScroll: (e) => {
      const offset = e.contentOffset.x;
      const moved = Math.abs(offset - x.get());
      x.set(offset);
      // None of this when the wheel turns by itself.
      if (!byHand.get()) return;
      const at = Math.round(offset / STEP);
      if (at !== passed.get()) {
        passed.set(at);
        runOnJS(tick)();
      }
      // At rest on a day. Android says so itself only about 0.7 s later.
      if (!held.get() && moved < 1 && Math.abs(offset - at * STEP) < 1) runOnJS(openAt)(offset);
    },
    onEndDrag: (e) => {
      held.set(false);
      // Let go exactly on a day: it may not move again.
      const offset = e.contentOffset.x;
      if (Math.abs(offset - Math.round(offset / STEP) * STEP) < 1 && !e.velocity?.x)
        runOnJS(openAt)(offset);
    },
    onMomentumEnd: (e) => {
      if (!byHand.get()) return;
      byHand.set(false);
      runOnJS(openAt)(e.contentOffset.x);
    },
  });

  if (dates.length === 0) return null;
  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (Math.abs(w - width) >= 1) setSize({ width: w, at: middle.current });
      }}
      testID={testID}
    >
      {/* The place of the chosen day, lifted off the page. A day older than the wheel is not in it. */}
      {index >= 0 ? (
        <View pointerEvents="none" className="absolute inset-0 items-center">
          <View
            className={`h-full overflow-visible rounded-control ${raised.fill}`}
            style={[{ width: STEP + 8, transform: [{ translateX: shift }] }, lift]}
          >
            <View className="flex-1 rounded-control border-2 border-emerald bg-emerald/5" />
          </View>
        </View>
      ) : null}
      {ahead.length > 0 ? (
        <DaysAhead days={ahead} day={day} x={x} start={before + STEP} still={reduce} />
      ) : null}
      <Animated.FlatList
        // A new width is a new list: Android keeps the old space at the sides, and no day stood in the middle.
        key={width}
        ref={list}
        horizontal
        inverted
        data={newestFirst}
        keyExtractor={(d) => d}
        getItemLayout={(_, i) => ({ length: STEP, offset: after + STEP * i, index: i })}
        contentContainerStyle={{ paddingStart: after, paddingEnd: before, paddingVertical: 6 }}
        contentOffset={{ x: from * STEP, y: 0 }}
        initialNumToRender={from + 10}
        // Three widths of days to each side; the list's own ten are a hundred days that nobody sees.
        windowSize={7}
        snapToInterval={STEP}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        testID="day-wheel"
        renderItem={({ item: d, index: i }) => {
          const shown = day(d);
          return (
            <WheelCell
              date={d}
              index={i}
              x={x}
              still={reduce}
              isToday={d === today}
              selected={d === selected}
              top={shown.top}
              number={shown.number}
              dot={shown.dot}
              label={shown.label}
              hint={shown.hint}
              onPick={pickDay}
              testID={dayTestID?.(d)}
            />
          );
        }}
      />
    </View>
  );
}
