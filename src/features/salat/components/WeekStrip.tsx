import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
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

import { haptic } from '@/ui/haptics';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { useRaised } from '@/ui/raised';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';

import { beforeCounting, DOT_CLASS, dayDot } from '../logic/calendar';
import type { SalatDayCount } from '../types';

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

/**
 * The prayer dates up to today as a wheel, with a dot each: the day in the middle is the one shown. It turns back as far as the
 * calendar does, with a faint tick a day and a firmer one where it stops, and takes the place of the arrows in the arch
 * (owner's phone tests, 2026-12-28 and 2026-12-29; the website shows seven days). The list is inverted, so it opens on today.
 */
export function WeekStrip({
  days,
  excused,
  known,
  since,
  selected,
  today,
  weekday,
  dayNumber,
  num,
  dayName,
  onPick,
}: {
  /** Oldest first. */
  days: readonly SalatDayCount[];
  /** Rayhanah days: a flower-coloured dot, never a missed one. Empty in discreet mode. */
  excused: ReadonlySet<string>;
  /** Her days are known. Before that a past day says nothing: it could be one of them. */
  known: boolean;
  /** The day counting began, or null while that is not known. */
  since: string | null;
  selected: string;
  today: string;
  /** The narrow weekday of a date ("T"). */
  weekday: (date: string) => string;
  /** The day of the month, in the person's digits. */
  dayNumber: (date: string) => string;
  /** A number in the person's digits. */
  num: (n: number) => string;
  /** "Today", "Yesterday" or the date, for the screen reader. */
  dayName: (date: string) => string;
  onPick: (date: string) => void;
}) {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const raised = useRaised();
  const glow = useRaised('emerald');
  const lift = {
    boxShadow: `${String(raised.shadow.boxShadow)}, ${String(glow.shadow.boxShadow)}`,
  };
  const list = useRef<FlatList<SalatDayCount>>(null);
  const screen = useWindowDimensions();
  /** `at`: the day in the middle when the width was measured. */
  const [{ width, at: opensAt }, setSize] = useState({
    width: screen.width - PAGE_PADDING,
    at: -1,
  });
  const newestFirst = [...days].reverse();
  const index = newestFirst.findIndex((d) => d.date === selected);
  const [first] = useState(Math.max(0, index));
  const from = opensAt < 0 ? first : opensAt;
  /** So that the first and the last day can stand in the middle too. */
  const side = Math.max(0, (width - STEP) / 2);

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

  const tick = () => haptic('scroll');
  /** The day in the middle is the one shown. */
  const openAt = (offset: number) => {
    const at = Math.min(newestFirst.length - 1, Math.max(0, Math.round(offset / STEP)));
    const day = newestFirst[at];
    middle.current = at;
    if (!day || day.date === selected) return;
    haptic('select');
    onPick(day.date);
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

  if (days.length === 0) return null;
  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (Math.abs(w - width) >= 1) setSize({ width: w, at: middle.current });
      }}
      testID="week-strip"
    >
      {/* The place of the chosen day, lifted off the page. A day older than the wheel is not in it. */}
      {index >= 0 ? (
        <View pointerEvents="none" className="absolute inset-0 items-center">
          <View
            className={`h-full overflow-visible rounded-control ${raised.fill}`}
            style={[{ width: STEP + 8 }, lift]}
          >
            <View className="flex-1 rounded-control border-2 border-emerald bg-emerald/5" />
          </View>
        </View>
      ) : null}
      <Animated.FlatList
        // A new width is a new list: Android keeps the old space at the sides, and no day stood in the middle.
        key={width}
        ref={list}
        horizontal
        inverted
        data={newestFirst}
        keyExtractor={(d) => d.date}
        getItemLayout={(_, i) => ({ length: STEP, offset: side + STEP * i, index: i })}
        contentContainerStyle={{ paddingHorizontal: side, paddingVertical: 6 }}
        contentOffset={{ x: from * STEP, y: 0 }}
        initialNumToRender={from + 10}
        snapToInterval={STEP}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        testID="day-wheel"
        renderItem={({ item: d, index: i }) => {
          const isSel = d.date === selected;
          const isToday = d.date === today;
          const silent =
            d.date > today ||
            (!isToday &&
              (!known || (!excused.has(d.date) && beforeCounting(d.date, d.completed, since))));
          const short = `${weekday(d.date)} ${dayNumber(d.date)}`;
          return (
            <OnWheel index={i} x={x} still={reduce}>
              <PressableScale
                haptic="select"
                onPress={() => onPick(d.date)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={t('salatTracker.selectDay', { short, day: dayName(d.date) })}
                accessibilityHint={
                  silent
                    ? undefined
                    : excused.has(d.date)
                      ? t('salatTracker.excusedPrayer')
                      : t('salatTracker.prayedOfFive', { done: num(d.completed), total: num(5) })
                }
                className="min-h-[60px] items-center justify-center gap-1 py-1.5"
                testID={`week-day-${d.date}`}
              >
                <Text
                  variant="caption"
                  weight="bold"
                  tone={isToday ? 'emerald' : 'muted'}
                  tight
                  numberOfLines={1}
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                >
                  {isToday ? t('common.today') : weekday(d.date)}
                </Text>
                <Text
                  variant="body"
                  weight="bold"
                  tone={isToday ? 'emerald' : 'ink'}
                  tight
                  tabular
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                >
                  {dayNumber(d.date)}
                </Text>
                <View
                  className={`h-2 w-2 rounded-full ${silent ? 'bg-ink/15' : excused.has(d.date) ? 'bg-pink' : DOT_CLASS[dayDot(d.completed)]}`}
                />
              </PressableScale>
            </OnWheel>
          );
        }}
      />
    </View>
  );
}
