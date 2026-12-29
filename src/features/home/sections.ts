import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, subscribePrefs, type PrefStore } from '@/lib/prefs';

// What Home shows besides the arch, the fasting card and the four cards; those are always there (owner, D62).
// Kept on this phone under a key of the app's own, not the website's synced `bustandeen_home_sections_off`: a choice made
// for the website's Home once hid parts here (owner's phone test, 2026-12-28). A `fasting` saved by an older version is
// ignored.

export const HOME_SECTIONS = ['today', 'verse'] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/** Until the person chooses: a clean page (owner, 2026-12-28). */
const SHOWN: Record<HomeSection, boolean> = { today: false, verse: false };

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
