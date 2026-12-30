import type { ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { isLightTheme, themeNames, tokens, type ColorName, type ThemeName } from '@/theme/tokens';

// Height (doc 06 section 4). Three levels: 0 lies flat (rows of long lists, all that is inside a card), 1 is a card, 2
// floats over the page (sheet, dialog, message, recitation bar). A black shadow is not seen on the dark themes, so a lit
// line along the top edge carries the height there. Android draws these from version 9, the lit line and the
// ring of a chosen tile from version 10; before that the border, the fill and the tick do the work.

/** What can be chosen is green; a Rayhanah answer is pink, a missed day gold. */
export type PickedTone = 'emerald' | 'pink' | 'gold';

export interface Elevation {
  card: ViewStyle;
  float: ViewStyle;
  /** What is chosen: a ring just inside its border, so nothing moves and no scroll view cuts it, and a quiet light under it. */
  picked: Record<PickedTone, ViewStyle>;
  /** The ring alone: a chosen tile while it is pressed. */
  ring: Record<PickedTone, ViewStyle>;
  /** The text field being typed in: a ring around it. */
  focus: ViewStyle;
  /** `card` while it is pressed: down on the page. */
  cardDown: ViewStyle;
}

const rgba = (theme: ThemeName, name: ColorName, a: number) => {
  const [r, g, b] = tokens[theme][name];
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

function elevation(theme: ThemeName): Elevation {
  const light = isLightTheme(theme);
  const lit = `inset 0px 1px 0px ${
    light ? rgba(theme, 'on-color', theme === 'sand' ? 0.45 : 0.9) : rgba(theme, 'ink', 0.12)
  }`;
  const drop = (y: number, blur: number, spread: number, a: number) =>
    `0px ${y}px ${blur}px ${spread}px ${rgba(theme, 'shade', a)}`;
  const ring = (tone: PickedTone) => `inset 0px 0px 0px 1px ${rgba(theme, tone, 1)}`;
  const picked = (tone: PickedTone) => ({
    boxShadow: `${ring(tone)}, 0px 6px 16px -6px ${rgba(theme, tone, light ? 0.4 : 0.35)}`,
  });
  return {
    card: {
      boxShadow: light
        ? `${lit}, ${drop(1, 2, 0, 0.18)}, ${drop(8, 18, -8, 0.5)}`
        : `${lit}, ${drop(8, 18, -8, 0.9)}`,
    },
    float: {
      boxShadow: light ? `${lit}, ${drop(-2, 24, -2, 0.45)}` : `${lit}, ${drop(-4, 28, 0, 0.9)}`,
    },
    picked: { emerald: picked('emerald'), pink: picked('pink'), gold: picked('gold') },
    ring: {
      emerald: { boxShadow: ring('emerald') },
      pink: { boxShadow: ring('pink') },
      gold: { boxShadow: ring('gold') },
    },
    focus: { boxShadow: `0px 0px 0px 1px ${rgba(theme, 'emerald', 1)}` },
    cardDown: { boxShadow: lit },
  };
}

const ELEVATION = Object.fromEntries(themeNames.map((t) => [t, elevation(t)])) as Record<
  ThemeName,
  Elevation
>;

export function useElevation(): Elevation {
  return ELEVATION[useTheme().theme];
}

/** The same surface while a finger is on it: its shadow falls to the page, the ring of a chosen one stays. */
export function pressedShadow(shadow: ViewStyle | undefined, up: Elevation): ViewStyle | undefined {
  if (shadow === up.card) return up.cardDown;
  const tone = (['emerald', 'pink', 'gold'] as const).find((t) => shadow === up.picked[t]);
  return tone ? up.ring[tone] : shadow;
}

export interface Raised {
  /** The card fill that stands off the page: a lighter step on dark pages (`surface`), the near-white
   *  `deep` on light pages, where the shadow carries the lift. */
  fill: string;
  /** The shadow of a card, or a coloured glow for a lit card. */
  shadow: ViewStyle;
}

/**
 * A raised card for lists that must read at a glance (the Prayer Times rows): on the near-black Night page a card's own
 * fill was too faint, so the owner asked for more contrast (2026-12-05). `glow` tints the shadow for the lit card
 * (current prayer, an open window).
 */
export function useRaised(glow?: 'emerald' | 'danger' | 'hero-gold'): Raised {
  const { theme } = useTheme();
  const light = isLightTheme(theme);
  return {
    fill: light ? 'bg-deep' : 'bg-surface',
    shadow: glow
      ? { boxShadow: `0px 6px 22px -6px ${rgba(theme, glow, light ? 0.45 : 0.55)}` }
      : ELEVATION[theme].card,
  };
}
