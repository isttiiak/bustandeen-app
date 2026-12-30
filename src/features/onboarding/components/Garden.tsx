import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

import { GROWN_AT, moonAt, nightAt, sunAt, warmAt } from '../logic/day';
import { STEPS, type Step } from '../logic/flow';
import { gardenPalette, type GardenPalette } from '../logic/palette';
import { Plant } from './Plant';

/** The scene is drawn in a square of this many units, whatever the phone. */
export const GARDEN = 328;
const RADIUS = 164;
const FOOT = 28;

const FAR_HILL = 'M0 226Q74 200 174 218T328 211V328H0Z';
const STARS = [
  [64, 84, 1.7],
  [114, 42, 1.2],
  [199, 30, 1.7],
  [252, 68, 1.3],
  [284, 124, 1.8],
  [154, 82, 1.2],
  [92, 128, 1.1],
  [226, 108, 1.2],
  [40, 142, 1.4],
] as const;
/** Where the fireflies start and how far they wander. */
const FIREFLIES = [
  [70, 196, 16, -20],
  [140, 176, -14, -16],
  [196, 200, 18, -24],
  [252, 184, -16, -18],
  [288, 214, -12, -22],
] as const;

/** Trees, seen from the place page on: [x, foot, height]. The second pair comes with the account. */
const TREES = [
  [58, 226, 78],
  [84, 224, 56],
] as const;
const LATE_TREES = [
  [286, 219, 70],
  [262, 220, 48],
] as const;

/** 0 to 1 when `on` becomes true: something new comes to the garden. */
function useArrival(on: boolean, still: boolean, delay = 0): SharedValue<number> {
  const v = useSharedValue(still && on ? 1 : 0);
  useEffect(() => {
    const to = on ? 1 : 0;
    v.set(
      still
        ? to
        : withDelay(
            on ? delay : 0,
            withTiming(to, { duration: 900, easing: Easing.out(Easing.back(1.2)) })
          )
    );
  }, [on, still, delay, v]);
  return v;
}

const fill = StyleSheet.absoluteFill;

function Layer({ unit, children }: { unit: number; children: ReactNode }) {
  return (
    <Svg
      style={fill}
      width={GARDEN * unit}
      height={GARDEN * unit}
      viewBox={`0 0 ${GARDEN} ${GARDEN}`}
    >
      {children}
    </Svg>
  );
}

function Tree({
  spot: [x, foot, h],
  on,
  delay,
  unit,
  c,
  still,
}: {
  spot: readonly [number, number, number];
  on: boolean;
  delay: number;
  unit: number;
  c: GardenPalette;
  still: boolean;
}) {
  const up = useArrival(on, still, delay);
  const w = h * 0.44;
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, up.get() * 3),
    transform: [{ scaleX: 0.5 + 0.5 * up.get() }, { scaleY: Math.max(0.01, up.get()) }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: (x - w / 2) * unit,
          top: (foot - h) * unit,
          transformOrigin: ['50%', '100%', 0],
        },
        style,
      ]}
    >
      <Svg width={w * unit} height={h * unit} viewBox="-22 -100 44 100">
        <Path
          d="M0 -100C20 -60 19 -15 2.5 -7V0H-2.5V-7C-19 -15 -20 -60 0 -100Z"
          fill={c.treeDark}
        />
        <Path d="M0 -100C20 -60 19 -15 2.5 -7C5 -30 5 -70 0 -100Z" fill={c.treeLight} />
      </Svg>
    </Animated.View>
  );
}

function Lamp({
  x,
  foot,
  on,
  delay,
  unit,
  c,
  day,
  wind,
  still,
}: {
  x: number;
  foot: number;
  on: boolean;
  delay: number;
  unit: number;
  c: GardenPalette;
  day: SharedValue<number>;
  wind: SharedValue<number>;
  still: boolean;
}) {
  const up = useArrival(on, still, delay);
  const post = useAnimatedStyle(() => ({
    opacity: Math.min(1, up.get() * 3),
    transform: [{ scaleY: Math.max(0.01, up.get()) }],
  }));
  // Lit as the evening comes, and never quite still.
  const light = useAnimatedStyle(() => {
    const lit = up.get() * Math.max(warmAt(day.get()) * 0.8, nightAt(day.get()));
    return { opacity: lit * (0.9 + 0.1 * Math.sin(wind.get() * 2 * Math.PI * 3 + x)) };
  });
  return (
    <>
      <Animated.View
        style={[{ position: 'absolute', left: (x - 46) * unit, top: (foot - 96) * unit }, light]}
      >
        <Svg width={92 * unit} height={92 * unit} viewBox="-46 -46 92 92">
          <Defs>
            <RadialGradient id={`lamp${x}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={c.gold} stopOpacity="0.6" />
              <Stop offset="0.45" stopColor={c.gold} stopOpacity="0.2" />
              <Stop offset="1" stopColor={c.gold} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle r={46} fill={`url(#lamp${x})`} />
        </Svg>
      </Animated.View>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: (x - 8) * unit,
            top: (foot - 66) * unit,
            transformOrigin: ['50%', '100%', 0],
          },
          post,
        ]}
      >
        <Svg width={16 * unit} height={66 * unit} viewBox="-8 -66 16 66">
          <Path d="M0 -39V0" stroke={c.post} strokeWidth={2.6} strokeLinecap="round" />
          <Path d="M-6 -56L0 -65L6 -56V-44L3 -39H-3L-6 -44Z" fill={c.post} />
          <Path d="M-4 -55L0 -61L4 -55V-45L2 -42H-2L-4 -45Z" fill={c.gold} />
        </Svg>
      </Animated.View>
    </>
  );
}

function Firefly({
  spot: [x, y, dx, dy],
  index,
  show,
  wind,
  unit,
  c,
}: {
  spot: readonly [number, number, number, number];
  index: number;
  show: SharedValue<number>;
  wind: SharedValue<number>;
  unit: number;
  c: GardenPalette;
}) {
  const style = useAnimatedStyle(() => {
    const a = 2 * Math.PI * (wind.get() + index * 0.21);
    return {
      opacity: show.get() * (0.45 + 0.45 * Math.sin(a * 2)),
      transform: [
        { translateX: (x + dx * Math.sin(a)) * unit },
        { translateY: (y + dy * Math.cos(a)) * unit },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: 4 * unit,
          height: 4 * unit,
          borderRadius: 2 * unit,
          backgroundColor: c.gold,
        },
        style,
      ]}
    />
  );
}

/**
 * The garden in its arch: one scene from the first page to the last. `day` moves the sun, the moon and the light; the page
 * decides what grows. Everything here moves on the UI thread, by transform and opacity, apart from the growing plants.
 */
export function Garden({
  step,
  day,
  size,
  still,
}: {
  step: Step;
  day: SharedValue<number>;
  /** The arch's width in dp. */
  size: number;
  /** Reduce animations: nothing moves by itself, and what comes is there at once. */
  still: boolean;
}) {
  const { theme } = useTheme();
  const c = gardenPalette(theme);
  const unit = size / GARDEN;
  const at = STEPS.indexOf(step);
  const from = (s: Step) => at >= STEPS.indexOf(s);
  const grown = GROWN_AT[step];

  // One slow breath for everything that moves in the wind.
  const wind = useSharedValue(0);
  const drift = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    wind.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.linear }), -1));
    drift.set(withRepeat(withTiming(1, { duration: 60_000, easing: Easing.linear }), -1));
  }, [still, wind, drift]);

  const rise = useArrival(true, still);
  const path = useArrival(from('place'), still);
  const evening = useArrival(from('look'), still, 500);

  const daySky = useAnimatedStyle(() => ({ opacity: (1 - nightAt(day.get())) * c.daySky }));
  const warm = useAnimatedStyle(() => ({ opacity: warmAt(day.get()) }));
  const nightSky = useAnimatedStyle(() => ({ opacity: nightAt(day.get()) * c.nightSky }));
  const nightGround = useAnimatedStyle(() => ({ opacity: nightAt(day.get()) * c.nightGround }));
  const stars = useAnimatedStyle(() => ({
    opacity: nightAt(day.get()) * (0.85 + 0.15 * Math.sin(2 * Math.PI * wind.get())),
  }));
  const starsToo = useAnimatedStyle(() => ({
    opacity: nightAt(day.get()) * (0.6 + 0.4 * Math.cos(2 * Math.PI * wind.get())),
  }));
  const clouds = useAnimatedStyle(() => ({
    opacity: 0.16 * (1 - nightAt(day.get())),
    transform: [{ translateX: (drift.get() * 460 - 110) * unit }],
  }));
  const sun = useAnimatedStyle(() => {
    const s = sunAt(day.get());
    return {
      opacity: day.get() < 3.6 ? 1 : 0,
      transform: [{ translateX: (s.x - 44) * unit }, { translateY: (s.y - 44) * unit }],
    };
  });
  const sunset = useAnimatedStyle(() => ({ opacity: warmAt(day.get()) }));
  const moon = useAnimatedStyle(() => {
    const m = moonAt(day.get());
    return {
      opacity: day.get() > 3.3 ? 1 : 0,
      transform: [{ translateX: (m.x - 44) * unit }, { translateY: (m.y - 44) * unit }],
    };
  });
  const ground = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - rise.get()) * 110 * unit }],
  }));
  const way = useAnimatedStyle(() => ({
    opacity: Math.min(1, path.get()),
    transform: [{ translateY: (1 - path.get()) * 40 * unit }],
  }));

  const arch = `M9 ${GARDEN - FOOT}V${RADIUS}A${RADIUS - 9} ${RADIUS - 9} 0 0 1 ${GARDEN - 9} ${RADIUS}V${GARDEN - FOOT}`;
  const world = { width: size, height: size };

  return (
    <View
      className="overflow-hidden border border-border"
      style={{
        ...world,
        backgroundColor: c.sky,
        borderTopLeftRadius: size / 2,
        borderTopRightRadius: size / 2,
        borderBottomLeftRadius: FOOT * unit,
        borderBottomRightRadius: FOOT * unit,
      }}
    >
      <Animated.View style={[fill, { backgroundColor: c.day }, daySky]} />
      <Animated.View style={[fill, { backgroundColor: c.night }, nightSky]} />
      <Animated.View style={[fill, warm]}>
        <Layer unit={unit}>
          <Defs>
            <LinearGradient id="low" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.15" stopColor={c.warm} stopOpacity="0" />
              <Stop offset="0.75" stopColor={c.warm} stopOpacity="0.55" />
            </LinearGradient>
          </Defs>
          <Rect width={GARDEN} height={GARDEN} fill="url(#low)" />
        </Layer>
      </Animated.View>

      {[stars, starsToo].map((style, half) => (
        <Animated.View key={half} style={[fill, style]}>
          <Layer unit={unit}>
            {STARS.filter((_, i) => i % 2 === half).map(([x, y, r]) => (
              <Circle key={x} cx={x} cy={y} r={r} fill={c.gold} />
            ))}
          </Layer>
        </Animated.View>
      ))}

      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, sun]}>
        <Svg width={88 * unit} height={88 * unit} viewBox="-44 -44 88 88">
          <Defs>
            <RadialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0.3" stopColor={c.gold} stopOpacity="0.5" />
              <Stop offset="1" stopColor={c.gold} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle r={44} fill="url(#sunGlow)" />
          <Circle r={17} fill={c.gold} />
        </Svg>
        {/* The same disc in the colour of the evening, faded in. */}
        <Animated.View style={[fill, sunset]}>
          <Svg width={88 * unit} height={88 * unit} viewBox="-44 -44 88 88">
            <Circle r={17} fill={c.warm} fillOpacity={0.75} />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, moon]}>
        <Svg width={88 * unit} height={88 * unit} viewBox="-44 -44 88 88">
          <Defs>
            <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0.2" stopColor={c.moon} stopOpacity="0.22" />
              <Stop offset="1" stopColor={c.moon} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle r={44} fill="url(#moonGlow)" />
          <Path
            transform="rotate(-18)"
            d="M6 -20A20 20 0 0 0 6 20A33 33 0 0 1 6 -20Z"
            fill={c.moon}
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 58 * unit }, clouds]}>
        <Svg width={110 * unit} height={74 * unit} viewBox="0 0 110 74">
          <Path d="M8 26a9 9 0 0 1 9-9 14 14 0 0 1 26-3 11 11 0 0 1 17 12z" fill={c.cloud} />
          <Path d="M58 66a7 7 0 0 1 7-7 11 11 0 0 1 20-2 9 9 0 0 1 14 9z" fill={c.cloud} />
        </Svg>
      </Animated.View>

      <Animated.View style={[fill, ground]}>
        <Layer unit={unit}>
          <Path d={FAR_HILL} fill={c.hillFar} />
        </Layer>
        {TREES.map((spot, i) => (
          <Tree
            key={spot[0]}
            spot={spot}
            on={from('place')}
            delay={250 + i * 180}
            unit={unit}
            c={c}
            still={still}
          />
        ))}
        {LATE_TREES.map((spot, i) => (
          <Tree
            key={spot[0]}
            spot={spot}
            on={from('note')}
            delay={250 + i * 180}
            unit={unit}
            c={c}
            still={still}
          />
        ))}
        <Layer unit={unit}>
          <Path d="M0 257Q104 240 194 254T328 246V328H0Z" fill={c.hillNear} />
        </Layer>
        <Animated.View style={[fill, way]}>
          <Layer unit={unit}>
            <Path
              d="M134 328C172 306 208 294 182 277S160 258 170 252L179 253C174 261 202 268 208 281S218 309 200 328Z"
              fill={c.path}
            />
          </Layer>
        </Animated.View>
        <Animated.View style={[fill, nightGround]}>
          <Layer unit={unit}>
            <Path d={FAR_HILL} fill={c.night} />
          </Layer>
        </Animated.View>

        <Lamp
          x={212}
          foot={266}
          on={from('reminders')}
          delay={300}
          unit={unit}
          c={c}
          day={day}
          wind={wind}
          still={still}
        />
        <Lamp
          x={140}
          foot={272}
          on={from('reminders')}
          delay={600}
          unit={unit}
          c={c}
          day={day}
          wind={wind}
          still={still}
        />

        <Plant
          grown={from('times') ? grown - 0.6 : 0}
          x={250}
          y={284}
          size={0.84}
          unit={unit}
          delay={250}
          colours={c.plants[1]}
          wind={wind}
          lag={0.3}
          still={still}
        />
        <Plant
          grown={from('look') ? grown - 0.2 : from('note') ? 2.6 : 0}
          x={48}
          y={302}
          size={0.74}
          unit={unit}
          delay={450}
          colours={c.plants[2]}
          wind={wind}
          lag={0.55}
          still={still}
        />
        <Plant
          grown={from('look') ? grown - 0.4 : 0}
          x={294}
          y={304}
          size={0.64}
          unit={unit}
          delay={600}
          colours={c.plants[3]}
          wind={wind}
          lag={0.8}
          still={still}
        />
        <Plant
          grown={grown}
          x={100}
          y={290}
          size={1.16}
          unit={unit}
          colours={c.plants[0]}
          wind={wind}
          still={still}
        />

        <Layer unit={unit}>
          <Path d="M0 311Q74 298 154 308T328 301V328H0Z" fill={c.hillFront} />
          <Ellipse cx={100} cy={291} rx={13} ry={3} fill={c.hillFront} />
        </Layer>
      </Animated.View>

      {still
        ? null
        : FIREFLIES.map((spot, i) => (
            <Firefly
              key={spot[0]}
              spot={spot}
              index={i}
              show={evening}
              wind={wind}
              unit={unit}
              c={c}
            />
          ))}

      <Layer unit={unit}>
        <Path d={arch} stroke={c.line} strokeOpacity={0.18} strokeWidth={1.2} fill="none" />
      </Layer>
    </View>
  );
}
