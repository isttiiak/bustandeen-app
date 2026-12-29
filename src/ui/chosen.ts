import { useTheme } from '@/theme/ThemeProvider';
import { isLightTheme, type ColorName } from '@/theme/tokens';

import type { TextTone } from './Text';

export type ChosenTone = 'emerald' | 'gold' | 'danger' | 'info';

export interface Chosen {
  /** Border and fill classes. */
  box: string;
  icon: ColorName;
  text: TextTone;
}

const SOLID: Record<ChosenTone, string> = {
  emerald: 'border-emerald bg-emerald',
  gold: 'border-gold bg-gold',
  danger: 'border-danger bg-danger',
  info: 'border-info bg-info',
};
const TINT: Record<ChosenTone, string> = {
  emerald: 'border-emerald bg-emerald/15',
  gold: 'border-gold bg-gold/15',
  danger: 'border-danger bg-danger/10',
  info: 'border-info/50 bg-info/15',
};

/**
 * How a chosen button looks. On Light and Sand a tint is nearly the page's own colour (owner's phone test of build 010),
 * so it is filled there; on the dark themes the tint stands out by itself. `soft` keeps the tint, for a mark the app set
 * and not the person.
 */
export function useChosen(): (tone: ChosenTone, soft?: boolean) => Chosen {
  const light = isLightTheme(useTheme().theme);
  return (tone, soft = false) =>
    light && !soft
      ? { box: SOLID[tone], icon: 'on-color', text: 'onColor' }
      : { box: TINT[tone], icon: tone, text: tone };
}
