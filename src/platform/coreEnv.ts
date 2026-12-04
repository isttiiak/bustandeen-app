import { configureCore, type CoreEnv } from '@bustandeen/core';

import { i18n } from '@/lib/i18n';
import { prefStore } from '@/lib/prefs';

// Binds @bustandeen/core to the phone (docs/03-ARCHITECTURE.md section 5). Imported for its effect by
// `src/lib/days.ts`, the app's door to core's days; later core callers import it the same way. Core reads its
// settings under the website's key names (`bustandeen_day_start_mode`, `bustandeen_calc_method`, the saved
// place ...) from the same encrypted MMKV store as every other preference.
//
// The zone map is not bound yet: no saved place exists in the app, and without one core never needs it (every
// day is the phone's date, as on the website). The saved-place task brings an on-device zone map; until then
// the loader refuses and core keeps working without it. The location never leaves the phone (rule 6).

export const appCoreEnv: CoreEnv = {
  kv: {
    getItem: (key) => prefStore.getString(key) ?? null,
    setItem: (key, value) => prefStore.setString(key, value),
    removeItem: (key) => prefStore.remove(key),
  },
  t: (key, defaultValue, options) => i18n.t(key, { defaultValue, ...options }),
  language: () => i18n.language,
  now: () => new Date(),
  loadZoneLookup: () => Promise.reject(new Error('No zone map in the app yet (saved place task)')),
};

configureCore(appCoreEnv);
