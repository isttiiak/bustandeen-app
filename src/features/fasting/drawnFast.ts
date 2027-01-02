import { useSyncExternalStore } from 'react';

import type { FastingLog } from './types';

// Discreet mode, on a day that is hers: what her taps on Home's fasting card look like (G9). Only drawn, as her salat are
// drawn done on Home: nothing here is stored, queued or sent, and it is gone when the app closes. No other page reads it.

let drawn: { day: string; log: FastingLog | undefined } | null = null;
const listeners = new Set<() => void>();

/** `log`: what the card shows for the day; undefined for nothing marked. */
export function drawFast(day: string, log: FastingLog | undefined): void {
  drawn = { day, log };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The log Home shows: the one drawn for that day while `hers`, else the real one. */
export function useDrawnFast(
  day: string,
  hers: boolean,
  log: FastingLog | undefined
): FastingLog | undefined {
  const d = useSyncExternalStore(subscribe, () => drawn);
  return hers && d?.day === day ? d.log : log;
}

/** For tests: as after the app was closed. */
export function resetDrawnFastForTests(): void {
  drawn = null;
}
