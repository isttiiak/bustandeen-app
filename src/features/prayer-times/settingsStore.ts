import { useSyncExternalStore } from 'react';

// Core reads the calculation method and ʿAṣr school from storage on every call (`bustandeen_calc_method`,
// `bustandeen_asr_madhab`), outside React. This counter tells memoised times (the Prayer Times page and Home) to
// read core again at once after a change, as the website's `settingsRev`.

let rev = 0;
const listeners = new Set<() => void>();

export function bumpPrayerSettings(): void {
  rev += 1;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Changes after the method or ʿAṣr school changed: a dependency for memoised times. */
export function usePrayerSettingsRev(): number {
  return useSyncExternalStore(subscribe, () => rev);
}
