import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

const W = 340;
const H = 110;
const CX = W / 2;
const CY = 92;
const RX = 150;
const RY = 74;

const point = (f: number) => ({
  x: CX - RX * Math.cos(f * Math.PI),
  y: CY - RY * Math.sin(f * Math.PI),
});
/** The arch from its start to `f`. It is never more than half an ellipse, so the short way round is right. */
const upTo = (f: number) => {
  const a = point(0);
  const b = point(f);
  return `M ${a.x} ${a.y} A ${RX} ${RY} 0 0 1 ${b.x} ${b.y}`;
};

/** The day of a fast as an arch, from suhoor to iftar, with words inside it. `at`: the sun's place, 0 to 1; null when
 *  there is no fast to follow. At large text the words go below the arch, where they have room. */
export function FastArch({ at, children }: { at: number | null; children: ReactNode }) {
  const theme = useTheme();
  const below = useWindowDimensions().fontScale > 1.3;
  const sun = at === null ? null : point(at);
  return (
    <View>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: '100%', aspectRatio: W / H }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Path
            d={upTo(1)}
            stroke={theme.color('border')}
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={at === null ? '1 10' : undefined}
            fill="none"
          />
          {sun && at ? (
            <Path
              d={upTo(at)}
              stroke={theme.color('emerald')}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
            />
          ) : null}
          {sun ? (
            <>
              <Circle cx={sun.x} cy={sun.y} r={15} fill={theme.color('gold')} opacity={0.18} />
              <Circle cx={sun.x} cy={sun.y} r={8} fill={theme.color('gold')} />
            </>
          ) : null}
        </Svg>
      </View>
      {/* As tall as it was pulled up, so one line of words never lets the next row run into the arch's feet. */}
      <View className={`items-center ${below ? 'pt-1' : '-mt-[71px] min-h-[71px] px-14'}`}>
        {children}
      </View>
    </View>
  );
}
