import { useCallback, useEffect, useRef, useState } from 'react';

import { LIGHT_MS } from '@/ui/Moments';
import { useReduceMotion } from '@/ui/motion';

import { ALL_AT, type Moment } from '../logic/moments';
import type { PrayerId } from '../types';

export interface SalatMoment extends Moment {
  id: number;
  /** The prayer date and the prayer that were tapped; no prayer when Home shows the light of all five later that day. */
  date: string;
  prayer: PrayerId | null;
}

/** A tap's movements are over well before this; then the page is still again. */
const SHORT_MS = 1500;

/**
 * The moment that follows the person's own tap. It is armed by the tap and forgotten after its time, so it plays once.
 * A part of the page plays it only when the prayer is also shown as marked, and that comes from the outbox: the mark is
 * saved before anything moves, and nothing here can hold it up.
 */
export function useSalatMoment() {
  const reduce = useReduceMotion();
  const [moment, setMoment] = useState<SalatMoment | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const last = useRef(0);

  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setMoment(null);
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** `onAll` is called when the light goes round the card (at once when nothing moves). */
  const play = useCallback(
    (m: Moment, date: string, prayer: PrayerId | null, onAll?: () => void) => {
      stop();
      last.current += 1;
      setMoment({ ...m, id: last.current, date, prayer });
      if (m.all && onAll) {
        if (reduce) onAll();
        else timers.current.push(setTimeout(onAll, ALL_AT));
      }
      timers.current.push(
        setTimeout(() => setMoment(null), m.all ? ALL_AT + LIGHT_MS + 200 : SHORT_MS)
      );
    },
    [reduce, stop]
  );
  return { moment, play, stop };
}
