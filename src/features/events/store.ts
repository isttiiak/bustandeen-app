import { useMemo, useSyncExternalStore } from 'react';

import { useLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

import {
  readCalendarPrefs,
  writeCalendarPrefs,
  type CalendarPrefs,
  type RawCalendarPrefs,
} from './logic/calendarPrefs';

// The calendar's settings, read once from the phone and saved on every change.

const KEYS = [
  'calendarLayers',
  'calendarGrid',
  'calendarWeekStart',
  'calendarWeekend',
  'calendarShow',
] as const satisfies readonly (keyof RawCalendarPrefs)[];

export function createCalendarStore(store: PrefStore) {
  const listeners = new Set<() => void>();
  const load = (): RawCalendarPrefs =>
    Object.fromEntries(
      KEYS.map((k) => [k, store.getString(PREF_KEYS[k])]).filter(([, v]) => v !== undefined)
    );
  let raw = load();
  const set = (next: RawCalendarPrefs) => {
    raw = next;
    listeners.forEach((l) => l());
  };
  return {
    get: () => raw,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(change: Partial<Omit<CalendarPrefs, 'gridKinds'>>) {
      const written = writeCalendarPrefs(change);
      for (const k of KEYS) {
        const value = written[k];
        if (value !== undefined) store.setString(PREF_KEYS[k], value);
      }
      set({ ...raw, ...written });
    },
    /** Reads the phone again (tests; later, preference sync). */
    reload: () => set(load()),
  };
}

export const calendarStore = createCalendarStore(prefStore);

export function useCalendarPrefs(country: string | null): CalendarPrefs {
  const raw = useSyncExternalStore(calendarStore.subscribe, calendarStore.get);
  const lang = useLang();
  return useMemo(() => readCalendarPrefs(raw, country, lang), [raw, country, lang]);
}
