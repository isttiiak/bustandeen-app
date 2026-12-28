import { configureCore, type CoreEnv, type ZoneLookup } from '@bustandeen/core';

import { i18n } from '@/lib/i18n';
import { prefStore } from '@/lib/prefs';

import { installDateFormatters } from './fastDates';

// Binds @bustandeen/core to the phone (docs/03-ARCHITECTURE.md section 5). Imported for its effect by
// `src/lib/days.ts`, the app's door to core's days; later core callers import it the same way. Core reads its
// settings under the website's key names (`bustandeen_day_start_mode`, `bustandeen_calc_method`, the saved
// place ...) from the same encrypted MMKV store as every other preference.
//
// The zone map is the website's (`@photostructure/tz-lookup` 11.8.0, D30): pure JavaScript, on the device, so the
// location never leaves the phone (rule 6). Loaded lazily as on the website; Metro bundles it anyway, but the
// table is only parsed once a place is saved and core asks for it.

export const appCoreEnv: CoreEnv = {
  kv: {
    getItem: (key) => prefStore.getString(key) ?? null,
    setItem: (key, value) => prefStore.setString(key, value),
    removeItem: (key) => prefStore.remove(key),
  },
  t: (key, defaultValue, options) => i18n.t(key, { defaultValue, ...options }),
  language: () => i18n.language,
  now: () => new Date(),
  loadZoneLookup: () =>
    Promise.resolve().then(() => {
      // A deferred require, not `import()`: Metro runs a module's code only on its first require, so the
      // zone table is still parsed only when core first asks for it, and Jest can load it too.
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- deferred load, see above
      const m = require('@photostructure/tz-lookup') as ZoneLookup | { default: ZoneLookup };
      return typeof m === 'function' ? m : m.default;
    }),
};

installDateFormatters();
configureCore(appCoreEnv);
