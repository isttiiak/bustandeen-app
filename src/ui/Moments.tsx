import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import type { ColorName } from '@/theme/tokens';

import { archRadius } from './Art';
import { Icon } from './Icon';
import { duration, easeOut, useReduceMotion } from './motion';
import { Text, type TextProps } from './Text';

// The small lights of a moment: a mark made, a goal reached, a fast kept. They play when they are mounted, so the screen
// mounts them only as the answer to the person's own action, and a page that is only opened stays still. With "Reduce
// animations" nothing moves: the check fades in, and the rings and the gold line are not drawn at all.
// They are decoration: hidden from screen readers, and they never catch a tap.

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** How long the gold line takes to go round a card and fade. */
export const LIGHT_MS = 1300;
/** The part of that time in which the line is drawn; the rest is the fade. */
const DRAWN_BY = 0.62;

/** Content that fades in once. The one movement that "Reduce animations" keeps, as a fade is not a movement. */
export function Appear({ children, className }: { children?: ReactNode; className?: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: 180, easing: easeOut, reduceMotion: ReduceMotion.Never }));
  }, [p]);
  // Never fully hidden: on a busy phone the fade can start late (see `Rise`).
  const style = useAnimatedStyle(() => ({ opacity: 0.25 + 0.75 * p.get() }));
  return (
    <Animated.View className={className} style={style}>
      {children}
    </Animated.View>
  );
}

// `Icon`'s check is 19.8 long. The dash starts a little before the path, or its round end would show as a dot.
const CHECK = 'M5 13l4 4L19 7';
const DASH = 20;
const HIDDEN = 23;

/** The app's check mark, drawn by an unseen pen. `animate` is read once, when the check appears: later it only rests. */
export function DrawnCheck({
  animate = false,
  delay = 60,
  size = 24,
  color = 'ink',
}: {
  animate?: boolean;
  delay?: number;
  size?: number;
  color?: ColorName;
}) {
  const reduce = useReduceMotion();
  const [play] = useState(animate);
  if (!play) return <Icon name="check" size={size} color={color} />;
  if (reduce)
    return (
      <Appear>
        <Icon name="check" size={size} color={color} />
      </Appear>
    );
  return <Pen delay={delay} size={size} color={color} />;
}

function Pen({ delay, size, color }: { delay: number; size: number; color: ColorName }) {
  const theme = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(delay, withTiming(1, { duration: 240, easing: easeOut })));
  }, [p, delay]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: HIDDEN * (1 - p.get()) }));
  return (
    <Svg
      testID="drawn-check"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.color(color)}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AnimatedPath d={CHECK} strokeDasharray={[DASH, DASH * 2]} animatedProps={animatedProps} />
    </Svg>
  );
}

/** One ring of light that leaves a round point and fades. Fills its parent, which must be round. */
export function Ripple({
  delay = 0,
  color = 'gold',
  scale = 2,
}: {
  delay?: number;
  color?: ColorName;
  scale?: number;
}) {
  const theme = useTheme();
  const reduce = useReduceMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduce) p.set(withDelay(delay, withTiming(1, { duration: 520, easing: easeOut })));
  }, [p, delay, reduce]);
  const style = useAnimatedStyle(() => {
    const at = p.get();
    // Unseen while it waits for its turn.
    return {
      opacity: at === 0 ? 0 : 0.75 * (1 - at),
      transform: [{ scale: 1 + (scale - 1) * at }],
    };
  });
  if (reduce) return null;
  return (
    <Animated.View
      testID="ripple"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="rounded-full border-2"
      style={[StyleSheet.absoluteFill, { borderColor: theme.color(color) }, style]}
    />
  );
}

const LINE = 2.5;
/** `rounded-card`. */
const CARD_RADIUS = 20;
const ARCH_BOTTOM = 28;

/** The line round a card, or round the arch, clockwise from the start of the top edge; and how long it is. */
export function outline(
  w: number,
  h: number,
  shape: 'card' | 'arch'
): { d: string; length: number } {
  const i = LINE / 2;
  const top = (shape === 'arch' ? archRadius(w) : CARD_RADIUS) - i;
  const bottom = (shape === 'arch' ? ARCH_BOTTOM : CARD_RADIUS) - i;
  const right = w - i;
  const end = h - i;
  const d =
    `M ${i + top} ${i} L ${right - top} ${i} A ${top} ${top} 0 0 1 ${right} ${i + top} ` +
    `L ${right} ${end - bottom} A ${bottom} ${bottom} 0 0 1 ${right - bottom} ${end} ` +
    `L ${i + bottom} ${end} A ${bottom} ${bottom} 0 0 1 ${i} ${end - bottom} ` +
    `L ${i} ${i + top} A ${top} ${top} 0 0 1 ${i + top} ${i}`;
  const length =
    w -
    2 * i -
    2 * top +
    (w - 2 * i - 2 * bottom) +
    2 * (h - 2 * i - top - bottom) +
    Math.PI * (top + bottom);
  return { d, length };
}

/** A gold line that goes once round the card it lies on, then fades. Put it after the card, in a view of the card's size. */
export function CardLight({
  delay = 0,
  shape = 'card',
  color = 'gold',
  testID = 'card-light',
}: {
  delay?: number;
  shape?: 'card' | 'arch';
  color?: ColorName;
  testID?: string;
}) {
  const reduce = useReduceMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });
  if (reduce) return null;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize({ w: width, h: height });
      }}
    >
      {size.w > 0 ? <Line {...size} delay={delay} shape={shape} color={color} /> : null}
    </View>
  );
}

function Line({
  w,
  h,
  delay,
  shape,
  color,
}: {
  w: number;
  h: number;
  delay: number;
  shape: 'card' | 'arch';
  color: ColorName;
}) {
  const { d, length } = outline(w, h, shape);
  return (
    <Svg width={w} height={h}>
      <LightPath d={d} length={length} width={LINE} delay={delay} color={color} />
    </Svg>
  );
}

/** A line of light that runs along `d` once and fades, for inside an `Svg`. The caller leaves it out with reduce motion. */
export function LightPath({
  d,
  length,
  width,
  delay = 0,
  ms = LIGHT_MS,
  color = 'gold',
}: {
  d: string;
  length: number;
  width: number;
  delay?: number;
  ms?: number;
  color?: ColorName;
}) {
  const theme = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(delay, withTiming(1, { duration: ms, easing: easeOut })));
  }, [p, delay, ms]);
  const animatedProps = useAnimatedProps(() => {
    const at = p.get();
    return {
      strokeDashoffset: length * (1 - Math.min(1, at / DRAWN_BY)),
      // Nothing while it waits: a dash of no length can still show as a dot.
      strokeOpacity: at === 0 ? 0 : at < DRAWN_BY ? 1 : (1 - at) / (1 - DRAWN_BY),
    };
  });
  return (
    <AnimatedPath
      d={d}
      stroke={theme.color(color)}
      strokeWidth={width}
      fill="none"
      strokeDasharray={[length, length]}
      animatedProps={animatedProps}
    />
  );
}

/** A number that rolls once from its old value to the new one. Without `from` it is a plain number. */
export function RollingNumber({
  text,
  from,
  playKey,
  ...style
}: Omit<TextProps, 'children'> & {
  text: string;
  /** What it showed before, when the change is the person's own; null for any other change. */
  from: string | null;
  /** A new key rolls again. */
  playKey: number;
}) {
  const reduce = useReduceMotion();
  if (from === null || from === text || reduce) return <Text {...style}>{text}</Text>;
  return <Roll key={playKey} text={text} from={from} {...style} />;
}

const ROLL_BY = 14;
const ROLL_MS = 320;

function Roll({
  text,
  from,
  ...style
}: Omit<TextProps, 'children'> & { text: string; from: string }) {
  const p = useSharedValue(0);
  // The old number leaves the page after the roll, so it can never be read or found there.
  const [old, setOld] = useState<string | null>(from);
  useEffect(() => {
    p.set(withTiming(1, { duration: ROLL_MS, easing: easeOut }));
    const timer = setTimeout(() => setOld(null), ROLL_MS + duration.fast);
    return () => clearTimeout(timer);
  }, [p]);
  const coming = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateY: ROLL_BY * (1 - p.get()) }],
  }));
  const leaving = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - 2 * p.get()),
    transform: [{ translateY: -ROLL_BY * p.get() }],
  }));
  return (
    <View>
      <Animated.View style={old === null ? undefined : coming}>
        <Text {...style}>{text}</Text>
      </Animated.View>
      {old === null ? null : (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[{ position: 'absolute', top: 0, start: 0 }, leaving]}
        >
          <Text {...style} numberOfLines={1}>
            {old}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}
