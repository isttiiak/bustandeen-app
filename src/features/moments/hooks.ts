import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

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

/** The light of a goal the person has reached, once a day, on the page that is in front: Home for zikr, and for the Quran
 *  whichever of Home and the Quran tab is opened first. */
export function useGoalLight(topic: GoalTopic, day: string): { on: boolean; id: number } {
  const owner = useCacheOwner();
  const rev = useSyncExternalStore(ownActions.subscribe, ownActions.goalRev);
  const { on, id, play } = useOnce<true>(GOAL_LIGHT_AT + LIGHT_MS + 200);
  useFocusEffect(
    useCallback(() => {
      // `rev`: a goal can be saved a moment after this page is back in front.
      if (rev === 0 || !ownActions.takeGoal(topic, owner, day)) return;
      haptic('success');
      play(true);
    }, [rev, topic, owner, day, play])
  );
  return { on: on !== null, id };
}
