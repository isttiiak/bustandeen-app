import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

const W = 300;
const H = 118;
const R = { x: 132, y: 92 };
const C = { x: W / 2, y: 104 };
const MOON = 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z';

const point = (f: number) => ({
  x: C.x - R.x * Math.cos(f * Math.PI),
  y: C.y - R.y * Math.sin(f * Math.PI),
});
const upTo = (f: number) => {
  const [a, b] = [point(0), point(f)];
  return `M ${a.x} ${a.y} A ${R.x} ${R.y} 0 0 1 ${b.x} ${b.y}`;
};

/** The fast as the sun's way from suhoor to iftar, and after Maghrib the night as the moon's way to suhoor, on the
 *  Ramadan arch. The words inside say the same. At large text they go below the line, where they have room. */
export function RamadanSky({
  sky,
  children,
}: {
  sky: { at: number; night: boolean };
  children: ReactNode;
}) {
  const theme = useTheme();
  const below = useWindowDimensions().fontScale > 1.3;
  const gold = theme.color('hero-gold');
  const body = point(sky.at);
  return (
    <View testID="ramadan-sky">
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: '100%', aspectRatio: W / H }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Path
            d={upTo(1)}
            stroke={theme.color('hero-ink')}
            strokeOpacity={0.28}
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
          {sky.at > 0 ? (
            <Path
              d={upTo(sky.at)}
              stroke={gold}
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
            />
          ) : null}
          <Circle cx={body.x} cy={body.y} r={14} fill={gold} opacity={0.22} />
          {sky.night ? (
            <>
              <Circle cx={body.x} cy={body.y} r={11} fill={theme.color('hero')} />
              <Path
                d={MOON}
                fill={gold}
                transform={`translate(${body.x - 10} ${body.y - 10}) scale(0.85)`}
              />
            </>
          ) : (
            <Circle cx={body.x} cy={body.y} r={8} fill={gold} />
          )}
        </Svg>
      </View>
      <View className={`items-center ${below ? 'pt-2' : '-mt-[72px] px-10'}`}>{children}</View>
    </View>
  );
}
