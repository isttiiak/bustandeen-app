import { useSyncExternalStore } from 'react';

import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

// Counter settings kept on this phone only (P5-04): the language of the meanings and whether the screen stays
// awake while counting. The target and vibration use the web's own keys elsewhere (logic/target.ts, uiPrefs).

export type MeaningLang = 'app' | 'bn' | 'en';
export const MEANING_LANGS: readonly MeaningLang[] = ['app', 'bn', 'en'];

export interface ZikrSettings {
  meaningLang: MeaningLang;
  keepAwake: boolean;
}

export function parseMeaningLang(raw: string | undefined): MeaningLang {
  return raw === 'bn' || raw === 'en' ? raw : 'app';
}

/** The language meanings are shown in: the person's choice, or the app's language. */
export function meaningLangFor(setting: MeaningLang, appLang: string): 'bn' | 'en' {
  if (setting !== 'app') return setting;
  return appLang === 'bn' ? 'bn' : 'en';
}

export function createZikrSettings(store: PrefStore) {
  const listeners = new Set<() => void>();
  let state: ZikrSettings = {
    meaningLang: parseMeaningLang(store.getString(PREF_KEYS.zikrMeaningLang)),
    keepAwake: store.getString(PREF_KEYS.zikrKeepAwake) !== '0',
  };
  const emit = (next: Partial<ZikrSettings>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setMeaningLang(lang: MeaningLang) {
      if (lang === 'app') store.remove(PREF_KEYS.zikrMeaningLang);
      else store.setString(PREF_KEYS.zikrMeaningLang, lang);
      emit({ meaningLang: lang });
    },
    setKeepAwake(on: boolean) {
      store.setString(PREF_KEYS.zikrKeepAwake, on ? '1' : '0');
      emit({ keepAwake: on });
    },
  };
}

export const zikrSettings = createZikrSettings(prefStore);

export function useZikrSettings(): ZikrSettings {
  return useSyncExternalStore(zikrSettings.subscribe, zikrSettings.get);
}
