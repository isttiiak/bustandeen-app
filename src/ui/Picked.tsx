import { View } from 'react-native';

import { Icon } from './Icon';

// How a chosen tile looks on every theme (owner's phone test of build 012: on Light and Sand a tint alone cannot be told
// from the page). A thick border and a filled mark; the others keep an empty ring. Small pills are filled (`useChosen`).

/** Border and fill of a tile that can be chosen. The border is as thick on both, so nothing moves. */
export const pickedBox = (on: boolean) =>
  on ? 'border-2 border-emerald bg-emerald/15' : 'border-2 border-border/60 bg-surface/50';

/** The mark at the end of such a tile: a filled one with a check, or an empty ring (a box where several can be chosen). */
export function PickedMark({ on, multi = false }: { on: boolean; multi?: boolean }) {
  return (
    <View
      className={`h-6 w-6 items-center justify-center border-2 ${multi ? 'rounded-md' : 'rounded-full'} ${
        on ? 'border-emerald-dim bg-emerald-dim' : 'border-ink/40'
      }`}
      testID={on ? 'picked-mark' : undefined}
    >
      {on ? <Icon name="check" size={14} color="on-color" /> : null}
    </View>
  );
}
