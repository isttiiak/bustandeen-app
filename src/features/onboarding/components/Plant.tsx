import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { PLANT_COLOURS, plantPaths, type PlantColour, type PlantPaths } from '../logic/plant';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const BOX = { w: 76, h: 104 };
const GROW_MS = 1500;

function Part({
  paths,
  name,
  fill,
}: {
  paths: SharedValue<PlantPaths>;
  name: PlantColour;
  fill: string;
}) {
  const props = useAnimatedProps(() => ({ d: paths.get()[name] }));
  return <AnimatedPath animatedProps={props} fill={fill} />;
}

/** One plant that grows to `grown` and moves a little in the wind. `x` and `y` are its foot, in the scene's units. */
export function Plant({
  grown,
  x,
  y,
  size,
  unit,
  delay = 0,
  colours,
  wind,
  lag = 0,
  still,
}: {
  grown: number;
  x: number;
  y: number;
  size: number;
  /** Pixels for one unit of the scene. */
  unit: number;
  delay?: number;
  colours: Record<PlantColour, string>;
  wind: SharedValue<number>;
  /** So that no two plants move together. */
  lag?: number;
  still: boolean;
}) {
  const g = useSharedValue(still ? grown : 0);
  useEffect(() => {
    g.set(
      still
        ? grown
        : withDelay(
            delay,
            withTiming(grown, { duration: GROW_MS, easing: Easing.inOut(Easing.cubic) })
          )
    );
  }, [grown, still, delay, g]);
  const paths = useDerivedValue(() => plantPaths(g.get()));
  const k = size * unit;
  const sway = useAnimatedStyle(() => ({
    transform: [{ rotate: `${1.6 * Math.sin(2 * Math.PI * (wind.get() + lag))}deg` }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * unit - (BOX.w / 2) * k,
          top: y * unit - (BOX.h - 2) * k,
          transformOrigin: ['50%', '98%', 0],
        },
        sway,
      ]}
    >
      <Svg
        width={BOX.w * k}
        height={BOX.h * k}
        viewBox={`${-BOX.w / 2} ${2 - BOX.h} ${BOX.w} ${BOX.h}`}
      >
        {PLANT_COLOURS.map((name) => (
          <Part key={name} paths={paths} name={name} fill={colours[name]} />
        ))}
      </Svg>
    </Animated.View>
  );
}
