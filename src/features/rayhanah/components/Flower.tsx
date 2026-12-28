import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

const PETAL = 'M12 12c-2.2-1.6-2.6-5.2 0-8 2.6 2.8 2.2 6.4 0 8z';
const TURNS = [0, 72, 144, 216, 288];

/** The five-petal flower of her days. Decorative: the words beside it say the same. */
export function Flower({ size, onHero = false }: { size: number; onHero?: boolean }) {
  const theme = useTheme();
  const petal = theme.color(onHero ? 'hero-pink' : 'pink');
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {TURNS.map((d) => (
        <G key={d} rotation={d} origin="12, 12">
          <Path d={PETAL} fill={petal} fillOpacity={0.85} />
        </G>
      ))}
      <Circle cx={12} cy={12} r={2} fill={theme.color(onHero ? 'hero-gold' : 'gold')} />
    </Svg>
  );
}

/** One flower for each day so far. Past what fits calmly (40 days of nifas) the day number alone says it. */
export function DayFlowers({ days }: { days: number }) {
  if (days > 21) return null;
  return (
    <View
      className="flex-row flex-wrap justify-center gap-1.5 self-stretch px-4"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: days }, (_, i) => (
        <Flower key={i} size={20} onHero />
      ))}
    </View>
  );
}
