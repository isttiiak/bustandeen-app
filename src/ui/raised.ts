import type { ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { isLightTheme, tokens, type ColorName } from '@/theme/tokens';

export interface Raised {
  /** The card fill that stands off the page: a lighter step on dark pages (`surface`), the near-white
   *  `deep` on light pages, where the shadow carries the lift. */
  fill: string;
  /** A soft drop shadow, or a coloured glow for a lit card. */
  shadow: ViewStyle;
}

const rgba = (theme: Parameters<typeof isLightTheme>[0], name: ColorName, a: number) => {
  const [r, g, b] = tokens[theme][name];
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

/**
 * A raised card for lists that must read at a glance (the Prayer Times rows). Doc 06 section 4 prefers border and
 * surface contrast; on the near-black Night page that alone was too faint, so the owner asked for more contrast
 * and a shadow (2026-12-05). `glow` tints the shadow for the lit card (current prayer, an open window).
 */
export function useRaised(glow?: 'emerald' | 'danger' | 'hero-gold'): Raised {
  const { theme } = useTheme();
  const light = isLightTheme(theme);
  const shadow: ViewStyle = glow
    ? { boxShadow: `0px 6px 22px -6px ${rgba(theme, glow, light ? 0.45 : 0.55)}` }
    : {
        boxShadow: light
          ? `0px 8px 20px -8px ${rgba(theme, 'shade', 0.55)}`
          : `0px 10px 24px -10px ${rgba(theme, 'shade', 0.9)}`,
      };
  return { fill: light ? 'bg-deep' : 'bg-surface', shadow };
}

/** The soft shadow under a card on the light themes, whose page and card are nearly the same; none on the dark ones. */
export function useCardShadow(): ViewStyle | undefined {
  const { theme } = useTheme();
  const { shadow } = useRaised();
  return isLightTheme(theme) ? shadow : undefined;
}
