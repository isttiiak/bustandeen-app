import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';

import { COLOURINGS, LOOK_IDS, SHAPES, type LookId, type ShapeId } from './looks';

/** How a card looks. The last choice is the first one next time, on this phone only. */
export interface CardStyle {
  look: LookId;
  colour: number;
  shape: ShapeId;
}

const FIRST: CardStyle = { look: 'mihrab', colour: 0, shape: 'portrait' };

export function cardStyleFrom(saved: string | undefined): CardStyle {
  try {
    const { look, colour, shape } = JSON.parse(saved ?? '{}') as Record<string, unknown>;
    return {
      look: LOOK_IDS.find((id) => id === look) ?? FIRST.look,
      colour:
        typeof colour === 'number' && Number.isInteger(colour) && colour >= 0 && colour < COLOURINGS
          ? colour
          : FIRST.colour,
      shape: SHAPES.find((s) => s.id === shape)?.id ?? FIRST.shape,
    };
  } catch {
    return FIRST;
  }
}

const read = () => prefStore.getString(PREF_KEYS.shareCard);

export const setCardStyle = (style: CardStyle) =>
  prefStore.setString(PREF_KEYS.shareCard, JSON.stringify(style));

export function useCardStyle(): CardStyle {
  return cardStyleFrom(useSyncExternalStore(subscribePrefs, read));
}

/** Another picture than the one that is shown, in any of its colours. */
export function surprise(now: CardStyle, roll: () => number = Math.random): CardStyle {
  const others = LOOK_IDS.filter((id) => id !== now.look);
  return {
    ...now,
    look: others[Math.floor(roll() * others.length)] ?? now.look,
    colour: Math.floor(roll() * COLOURINGS),
  };
}
