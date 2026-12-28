import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, subscribePrefs, type PrefStore } from '@/lib/prefs';

// What Home shows besides the arch and the four cards. Kept on this phone under a key of the app's own: the website's
// `bustandeen_home_sections_off` starts with fasting off and is synced, so the fasting card stayed hidden in the app for
// anyone who had changed the website's Home (owner's phone test, 2026-12-28).

export const HOME_SECTIONS = ['fasting', 'today', 'verse'] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/** Until the person chooses: a clean page with the fasting card (owner, 2026-12-28). */
const SHOWN: Record<HomeSection, boolean> = { fasting: true, today: false, verse: false };

function read(store: PrefStore): Partial<Record<HomeSection, unknown>> {
  try {
    const saved: unknown = JSON.parse(store.getString(PREF_KEYS.appHome) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

export function isOnHome(section: HomeSection, store: PrefStore = prefStore): boolean {
  const saved = read(store)[section];
  return typeof saved === 'boolean' ? saved : SHOWN[section];
}

export const setOnHome = (section: HomeSection, on: boolean, store: PrefStore = prefStore): void =>
  store.setString(PREF_KEYS.appHome, JSON.stringify({ ...read(store), [section]: on }));

export const useOnHome = (section: HomeSection): boolean =>
  useSyncExternalStore(subscribePrefs, () => isOnHome(section));
