import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Card } from '@/ui/Card';
import { ProgressRing } from '@/ui/Feedback';
import { Icon, type IconName } from '@/ui/Icon';
import { CardLight, DrawnCheck, RollingNumber } from '@/ui/Moments';
import { easeOut, springSoft, useReduceMotion } from '@/ui/motion';
import { Text } from '@/ui/Text';

import { GOAL_LIGHT_AT, type OwnRoll } from '@/features/moments/hooks';
import { useTheme } from '@/theme/ThemeProvider';

import { counterCardValue } from '../cardValue';

/** Shell of a small Home card: icon and title on top, the value below. The whole card is a button. */
export function QuickCard({
  icon,
  title,
  onPress,
  label,
  calling,
  light = false,
  lightKey = 0,
  lightDelay = GOAL_LIGHT_AT,
  goalMet = false,
  children,
}: {
  icon: IconName;
  title: string;
  onPress: () => void;
  label: string;
  /** Show the soft calling rings (empty zikr card). */
  calling?: boolean;
  /** The gold line goes round the card, once for each `lightKey`. */
  light?: boolean;
  lightKey?: number;
  lightDelay?: number;
  /** Today's goal is reached: a small gold check stays until the day ends. */
  goalMet?: boolean;
  children: ReactNode;
}) {
  const card = (
    <Card
      onPress={onPress}
      accessibilityLabel={label}
      className="min-h-36 justify-between overflow-hidden p-4"
    >
      {calling ? <CallingRings /> : null}
      <View className="flex-row items-center gap-2">
        <View>
          <Icon name={icon} size={18} color="gold" />
          {light && icon === 'book' ? <PageTurn key={lightKey} /> : null}
        </View>
        <Text variant="small" tone="muted" weight="semibold" tight className="flex-1">
          {title}
        </Text>
        {goalMet ? <GoldCheck key={lightKey} animate={light} /> : null}
        <Icon name="chevron-end" size={14} color="gold-dim" mirrorInRtl />
      </View>
      <View className="items-start">{children}</View>
    </Card>
  );
  return (
    <View>
      {card}
      {light ? <CardLight key={lightKey} delay={lightDelay} /> : null}
    </View>
  );
}

/** Today's goal is reached. It pops in and its check is drawn only with the light; opened later it is simply there. */
function GoldCheck({ animate }: { animate: boolean }) {
  const reduce = useReduceMotion();
  const p = useSharedValue(animate && !reduce ? 0.4 : 1);
  useEffect(() => {
    p.set(withDelay(GOAL_LIGHT_AT / 2, withSpring(1, springSoft)));
  }, [p]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: p.get() }] }));
  return (
    <Animated.View
      testID="goal-check"
      style={style}
      className="h-5 w-5 items-center justify-center rounded-full bg-gold"
    >
      <DrawnCheck animate={animate} delay={GOAL_LIGHT_AT} size={13} color="deep" />
    </Animated.View>
  );
}

/** The right half of the `book` icon: one page, turning over the spine once. */
const PAGE =
  'M12 6.253C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253';

function PageTurn() {
  const theme = useTheme();
  const reduce = useReduceMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduce) p.set(withDelay(GOAL_LIGHT_AT, withTiming(1, { duration: 640, easing: easeOut })));
  }, [p, reduce]);
  const style = useAnimatedStyle(() => ({
    opacity: p.get() >= 1 ? 0 : 1,
    transform: [{ scaleX: 1 - 2 * p.get() }],
  }));
  if (reduce) return null;
  return (
    <Animated.View
      testID="page-turn"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-0"
      style={style}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path d={PAGE} stroke={theme.color('gold')} strokeWidth={2} fill="none" />
      </Svg>
    </Animated.View>
  );
}

/** Soft rings that breathe from the card's corner on an empty zikr card, like a call going out: three times when Home opens.
 *  Without an end they kept the screen drawing all the time (owner's phone test of build 012: battery). */
function CallingRings() {
  const reduce = useReduceMotion();
  const t = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      if (reduce) return;
      t.set(
        withRepeat(
          withSequence(withTiming(1, { duration: 2600 }), withTiming(0, { duration: 2600 })),
          3
        )
      );
      // Setting it ends the movement.
      return () => t.set(0);
    }, [reduce, t])
  );
  const inner = useAnimatedStyle(() => ({
    opacity: 0.5 - t.get() * 0.3,
    transform: [{ scale: 1 + t.get() * 0.18 }],
  }));
  const outer = useAnimatedStyle(() => ({
    opacity: 0.3 - t.get() * 0.2,
    transform: [{ scale: 1 + t.get() * 0.12 }],
  }));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute -bottom-10 -end-10 h-36 w-36 items-center justify-center"
    >
      <Animated.View className="absolute h-36 w-36 rounded-full border border-gold" style={outer} />
      <Animated.View className="absolute h-24 w-24 rounded-full border border-gold" style={inner} />
    </View>
  );
}

/**
 * The value of a counter card, by one rule (owner, 2026-11-19): a count today if there is one, else
 * the running streak as a big number, else just the word. `calling` adds the breathing ring.
 */
export function CounterValue({
  count,
  streak,
  countLabel,
  streakLabel,
  word,
  roll,
  num,
}: {
  count: number;
  streak: number;
  countLabel: string;
  streakLabel: string;
  word: string;
  /** How today's count changed, so the person's own change rolls. */
  roll?: OwnRoll;
  num: (n: number) => string;
}) {
  const shown = counterCardValue(count, streak);
  if (shown.kind !== 'word') {
    const isCount = shown.kind === 'count';
    return (
      <View>
        <View className="flex-row items-center gap-1.5">
          {!isCount ? <Icon name="fire" size={22} color="warm" /> : null}
          <RollingNumber
            variant="display"
            tabular
            text={num(shown.value)}
            // From nothing the card showed the streak or a word, not a number of today.
            from={isCount && roll?.from ? num(roll.from) : null}
            playKey={roll?.playKey ?? 0}
          />
        </View>
        <Text variant="caption" tone="muted">
          {isCount ? countLabel : streakLabel}
        </Text>
      </View>
    );
  }
  return (
    <View className="justify-center">
      <Text variant="h1" tone="gold" display>
        {word}
      </Text>
    </View>
  );
}

/** Tracker card value: a small ring with done over five. */
export function TrackerValue({
  done,
  total,
  label,
  roll,
  num,
}: {
  done: number;
  total: number;
  label: string;
  /** How the number changed: only the person's own change moves the ring and the number. */
  roll: OwnRoll;
  num: (n: number) => string;
}) {
  const text = (n: number) => `${num(n)}/${num(total)}`;
  return (
    <ProgressRing
      progress={done / total}
      size={64}
      stroke={7}
      label={label}
      animate={roll.from !== null}
    >
      <RollingNumber
        variant="small"
        weight="bold"
        tabular
        tight
        text={text(done)}
        from={roll.from === null ? null : text(roll.from)}
        playKey={roll.playKey}
      />
    </ProgressRing>
  );
}
