import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

// Whether Home shows the fasting card (web `utils/homeSections.ts`, the same key and values). The app shows it until
// the person switches it off; the website starts with it off.

/** What the website has off until a choice is saved. A first choice here starts from it, so the rest stays as it is. */
const WEB_DEFAULT_OFF = ['quran', 'fasting'];

function readOff(store: PrefStore): string[] | null {
  const raw = store.getString(PREF_KEYS.homeSectionsOff);
  if (raw === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((h) => typeof h === 'string') : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const isFastingOnHome = (store: PrefStore = prefStore): boolean =>
  !readOff(store)?.includes('fasting');

export function setFastingOnHome(on: boolean, store: PrefStore = prefStore): void {
  const off = (readOff(store) ?? WEB_DEFAULT_OFF).filter((h) => h !== 'fasting');
  store.setString(PREF_KEYS.homeSectionsOff, JSON.stringify(on ? off : [...off, 'fasting']));
  listeners.forEach((l) => l());
}

export const useFastingOnHome = (): boolean =>
  useSyncExternalStore(subscribe, () => isFastingOnHome());
