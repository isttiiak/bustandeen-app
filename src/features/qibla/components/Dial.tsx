import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/ui/motion';

const SIZE = 260;
const C = SIZE / 2;
const POINTER = 20; // the fixed pointer's band above the dial (web: top 20)

// The website's KaabaIcon, drawn inside the marker (24-unit box).
const KAABA =
  'M4 8.5L12 5l8 3.5v8L12 20l-8-3.5zM4 8.5L12 12l8-3.5M12 12v8M4 10.8l8 3.5 8-3.5M14.6 13.2v4.4';

const FOLLOW = { mass: 1, stiffness: 90, damping: 20, overshootClamping: false } as const;

/** A tick every 10 degrees and its number every 30, except where a letter stands (native addition, owner 2026-12-28). */
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);

const BANGLA_POINTS = { N: 'উ', E: 'পূ', S: 'দ', W: 'প' } as const;

/**
 * The website's dial (`QiblaCompass.tsx`): a fixed gold pointer at the top (the top of the phone), the dial turned
 * by `-heading` so north on the dial points to real north, and the Kaaba marker on the dial at the bearing. Still
 * until a reading arrives. The marker ring turns emerald while the phone faces the Qibla (D34, native addition).
 * Hidden from screen readers: the screen says the bearing and the alignment in words.
 */
export function Dial({
  bearing,
  unwrapped,
  active,
  aligned,
}: {
  bearing: number;
  /** The unwrapped heading: the dial turns by its negative. */
  unwrapped: number;
  active: boolean;
  aligned: boolean;
}) {
  const theme = useTheme();
  const lang = useLang();
  const reduce = useReduceMotion();
  const rotation = useSharedValue(0);

  useEffect(() => {
    const to = active ? -unwrapped : 0;
    // A spring that does not swing past: it keeps its speed from one reading to the next, where the website's 150 ms tween
    // starts and stops at each (owner's phone test, 2026-12-28).
    rotation.value = reduce ? to : withSpring(to, FOLLOW);
  }, [active, unwrapped, reduce, rotation]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const gold = theme.color('hero-gold');
  const ink = theme.color('hero-ink');
  const border = theme.color('border');
  const ring = aligned ? theme.color('emerald') : gold;
  const r = C - 2;
  const cardinal: { id: keyof typeof BANGLA_POINTS; x: number; y: number; color: string }[] = [
    { id: 'N', x: C, y: 22, color: gold },
    { id: 'E', x: SIZE - 18, y: C + 4, color: ink },
    { id: 'S', x: C, y: SIZE - 12, color: ink },
    { id: 'W', x: 18, y: C + 4, color: ink },
  ];
  // Marker centre: near the rim, at the top before the bearing turn (web: top-9, 44 px wide).
  const markerY = 36 + 22;

  return (
    <View
      style={{ width: SIZE, height: SIZE + POINTER }}
      className="self-center"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="qibla-dial"
    >
      <Svg
        width={20}
        height={16}
        viewBox="0 0 20 16"
        style={{ position: 'absolute', top: 0, start: C - 10 }}
      >
        <Path d="M10 15 2 1h16z" fill={gold} />
      </Svg>
      <Animated.View
        style={[{ position: 'absolute', top: POINTER, width: SIZE, height: SIZE }, style]}
      >
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={C}
            cy={C}
            r={r}
            fill={theme.color('surface')}
            fillOpacity={0.6}
            stroke={border}
            strokeWidth={2}
          />
          <Circle
            cx={C}
            cy={C}
            r={r - 12}
            fill="none"
            stroke={border}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          {TICKS.map((deg) => (
            <G key={deg} rotation={deg} origin={`${C}, ${C}`}>
              <Line
                x1={C}
                y1={3}
                x2={C}
                y2={deg % 30 === 0 ? 11 : 7}
                stroke={ink}
                strokeOpacity={deg % 30 === 0 ? 0.7 : 0.35}
                strokeWidth={deg % 30 === 0 ? 1.5 : 1}
              />
              {deg % 30 === 0 && deg % 90 !== 0 ? (
                <SvgText
                  x={C}
                  y={24}
                  fill={ink}
                  fillOpacity={0.75}
                  fontSize={10}
                  textAnchor="middle"
                >
                  {digits(deg, lang)}
                </SvgText>
              ) : null}
            </G>
          ))}
          {cardinal.map((c) => (
            <SvgText
              key={c.id}
              x={c.x}
              y={c.y}
              fill={c.color}
              fillOpacity={c.id === 'N' ? 1 : 0.7}
              fontSize={12}
              fontWeight="bold"
              textAnchor="middle"
            >
              {lang === 'bn' ? BANGLA_POINTS[c.id] : c.id}
            </SvgText>
          ))}
          <G rotation={bearing} origin={`${C}, ${C}`} testID="qibla-marker">
            <Line
              x1={C}
              y1={C}
              x2={C}
              y2={C - r * 0.52}
              stroke={gold}
              strokeOpacity={0.6}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <Circle
              cx={C}
              cy={markerY}
              r={22}
              fill={theme.color('deep')}
              stroke={ring}
              strokeOpacity={aligned ? 1 : 0.5}
              strokeWidth={aligned ? 2 : 1}
            />
            <G transform={`translate(${C - 14}, ${markerY - 14}) scale(${28 / 24})`}>
              <Path
                d={KAABA}
                fill="none"
                // On the marker's own ground, not the arch's: Sand's arch gold is pale on it.
                stroke={theme.color('gold')}
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          </G>
          <Circle cx={C} cy={C} r={5} fill={gold} />
        </Svg>
      </Animated.View>
    </View>
  );
}
