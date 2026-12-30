import { tokens, type ColorName, type Rgb, type ThemeName } from '@/theme/tokens';

import type { PlantColour } from './plant';

// The garden's colours, all mixed from the theme's own tokens, so each theme has its garden.

const mix = (a: Rgb, b: Rgb, p: number): Rgb => [
  a[0] + (b[0] - a[0]) * p,
  a[1] + (b[1] - a[1]) * p,
  a[2] + (b[2] - a[2]) * p,
];
const css = (c: Rgb): string => `rgb(${c.map(Math.round).join(', ')})`;

export function gardenPalette(theme: ThemeName) {
  const c = (name: ColorName) => tokens[theme][name];
  const light = theme === 'light';
  const hill = (p: number) => css(mix(c('hero'), c('emerald-dim'), p));
  // On the light theme the leaves must stand off green hills, so they are darker there; elsewhere they are bright.
  const leaf = theme === 'sand' ? c('hero-good') : c('data-good');
  const plant = (petal: Rgb, inner: Rgb): Record<PlantColour, string> => ({
    stem: css(light ? c('emerald-dim') : mix(leaf, c('emerald-dim'), 0.3)),
    leafLight: css(light ? mix(leaf, c('emerald-dim'), 0.35) : mix(leaf, c('on-color'), 0.12)),
    leafDark: css(light ? c('emerald-dim') : mix(leaf, c('emerald-dim'), 0.35)),
    petal: css(petal),
    inner: css(inner),
    core: css(light ? c('data-mid') : c('hero-gold')),
  });
  const gold = light ? c('data-mid') : c('hero-gold');
  const pink = light ? mix(c('pink'), c('on-color'), 0.35) : c('hero-pink');
  return {
    sky: css(c('hero')),
    warm: css(light ? c('data-mid') : c('data-low')),
    /** Laid over the sky, and thinner over the ground, as the night comes. */
    night: css(light ? mix(c('ink'), c('info-dim'), 0.45) : c('shade')),
    nightSky: light ? 0.85 : 0.35,
    nightGround: light ? 0.42 : 0.18,
    /** By day the dark themes' sky is a little lighter. */
    day: css(light ? c('on-color') : c('info')),
    daySky: light ? 0.35 : 0.16,
    cloud: css(light ? c('on-color') : c('hero-ink')),
    hillFar: hill(light ? 0.3 : 0.45),
    hillNear: hill(light ? 0.45 : 0.7),
    hillFront: hill(light ? 0.62 : 0.95),
    path: css(mix(c('hero'), gold, light ? 0.5 : 0.42)),
    treeDark: hill(light ? 0.9 : 1),
    treeLight: css(mix(c('emerald-dim'), leaf, 0.4)),
    gold: css(gold),
    moon: css(light ? c('deep') : c('hero-ink')),
    post: css(mix(c('hero'), light ? c('ink') : gold, 0.55)),
    line: css(c('hero-ink')),
    plants: [
      plant(light ? c('data-low') : mix(c('data-low'), c('danger'), 0.35), pink),
      plant(pink, gold),
      plant(gold, light ? c('data-low') : c('data-low')),
      plant(light ? c('data-low') : c('warm'), pink),
    ] as const,
  };
}
export type GardenPalette = ReturnType<typeof gardenPalette>;
