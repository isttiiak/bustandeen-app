import { View, type ViewStyle } from 'react-native';

import { Icon } from './Icon';
import { useElevation, type PickedTone } from './raised';

// How a chosen tile looks on every theme (owner's phone test of build 012: on Light and Sand a tint alone cannot be told
// from the page). A green line with a ring (`usePickedShadow`), a tint, a bold label and a filled mark; the others keep a
// clear border and an empty ring. Small pills are filled (`useChosen`).

const PICKED: Record<PickedTone, string> = {
  emerald: 'border border-emerald bg-emerald/15',
  pink: 'border border-pink bg-pink/15',
  gold: 'border border-gold bg-gold/15',
};

/** Border and fill of a tile that can be chosen. The border is as thick on both, so nothing moves. */
export const pickedBox = (on: boolean, tone: PickedTone = 'emerald') =>
  on ? PICKED[tone] : 'border border-edge bg-deep';

/** The same for a day of a month, which has no room for a mark: today has a border, the others none. */
export const dayBox = (on: boolean, today: boolean, tone: PickedTone = 'emerald') =>
  on ? PICKED[tone] : today ? 'border border-edge' : 'border border-transparent';

/** The ring and the light of the chosen tile: goes with `pickedBox`, as the `shadow` of a `PressableScale` or a style. */
export function usePickedShadow(): (on: boolean, tone?: PickedTone) => ViewStyle | undefined {
  const { picked } = useElevation();
  return (on, tone = 'emerald') => (on ? picked[tone] : undefined);
}

/** The mark at the end of such a tile: a filled one with a check, or an empty ring (a box where several can be chosen). */
export function PickedMark({ on, multi = false }: { on: boolean; multi?: boolean }) {
  return (
    <View
      className={`h-6 w-6 items-center justify-center border-[1.5px] ${multi ? 'rounded-[8px]' : 'rounded-full'} ${
        on ? 'border-emerald bg-emerald' : 'border-edge'
      }`}
      testID={on ? 'picked-mark' : undefined}
    >
      {on ? <Icon name="check" size={14} color="void" /> : null}
    </View>
  );
}
