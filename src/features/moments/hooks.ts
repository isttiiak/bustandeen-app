import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useDiscreet, useRayhanahExcuse } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { salatToday } from '@/features/salat/logic/salatDay';
import { useCacheOwner } from '@/lib/query';
import { haptic } from '@/ui/haptics';
import { LIGHT_MS } from '@/ui/Moments';

import { ownActions, type GoalTopic, type OwnTopic } from './ownActions';

/** Something that is on for a moment after `play`, and then over: what is mounted while it is on plays once. `id` is new for
 *  each time and stays after it. */
export function useOnce<T>(ms: number): {
  on: T | null;
  id: number;
  play: (what: T) => void;
  stop: () => void;
} {
  const [state, setState] = useState<{ on: T | null; id: number }>({ on: null, id: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    setState((s) => (s.on === null ? s : { ...s, on: null }));
  }, []);
  const play = useCallback(
    (what: T) => {
      clearTimeout(timer.current);
      setState((s) => ({ on: what, id: s.id + 1 }));
      timer.current = setTimeout(stop, ms);
    },
    [ms, stop]
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { ...state, play, stop };
}

export interface OwnRoll {
  /** The number to show. While another page is in front it stays at what the person last saw here. */
  shown: number;
  /** The number to roll from, or null when the change is not the person's own. */
  from: number | null;
  /** New for each change. */
  playKey: number;
}

/** A number of a card, and whether it rolls. It rolls once, when the page is in front and the change is the person's own. */
export function useOwnRoll(topic: OwnTopic, value: number): OwnRoll {
  const rev = useSyncExternalStore(ownActions.subscribe, () => ownActions.rev(topic));
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  const [last, setLast] = useState({ value, rev, from: null as number | null, playKey: 0 });
  const own = rev !== last.rev;
  if (value !== last.value && (focused || !own)) {
    setLast({ value, rev, from: own ? last.value : null, playKey: last.playKey + 1 });
  }
  return { shown: last.value, from: last.from, playKey: last.playKey };
}

/** The goal's light waits for the page to slide into view, or its first part would not be seen. */
export const GOAL_LIGHT_AT = 300;

const onAppState = (changed: () => void) => {
  const sub = AppState.addEventListener('change', changed);
  return () => sub.remove();
};
/** A recitation goes on with the phone locked: a light shown then would be over before anyone sees it. */
const inBackground = () => AppState.currentState === 'background';

/** Calls `show` for a goal the person has reached, once a day, when the page is in front. It waits for that, also when the
 *  app was closed in between, and until the page is `ready`: it shows the goal as reached. */
export function useWaitingLight(
  topic: GoalTopic,
  day: string,
  show: () => void,
  ready = true
): void {
  const owner = useCacheOwner();
  const rev = useSyncExternalStore(ownActions.subscribe, ownActions.goalRev);
  const away = useSyncExternalStore(onAppState, inBackground);
  const discreet = useDiscreet();
  const quiet = useRayhanahExcuse(salatToday()).running || discreet;
  useFocusEffect(
    useCallback(() => {
      // `rev`: a goal can be saved a moment after this page is back in front.
      if (!away && ready && ownActions.takeGoal(topic, owner, day, quiet)) show();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `rev` is what makes it look again
    }, [rev, away, ready, topic, owner, day, quiet, show])
  );
}

/** The light round a card for a goal: Home for zikr, and for the Quran whichever of Home and the Quran tab is opened first. */
export function useGoalLight(topic: GoalTopic, day: string): { on: boolean; id: number } {
  const { on, id, play } = useOnce<true>(GOAL_LIGHT_AT + LIGHT_MS + 200);
  const show = useCallback(() => {
    haptic('success');
    play(true);
  }, [play]);
  useWaitingLight(topic, day, show);
  return { on: on !== null, id };
}
