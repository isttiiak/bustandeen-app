import { appCoreEnv } from '@/platform/coreEnv';

import type { HijriFixture } from './hijri';

/** Core's saved-place key, the website's name (read by `getIslamicDay` through `readSavedPlace`). */
const PLACE_KEY = 'bustandeen_location';

/** Sets the place core reads for `run`, then puts the previous value back, so a replay leaves the phone as it was. */
export function withSavedPlace(
  place: HijriFixture['today'][number]['place'],
  run: () => void
): void {
  const kv = appCoreEnv.kv;
  const before = kv.getItem(PLACE_KEY);
  try {
    if (place) kv.setItem(PLACE_KEY, JSON.stringify(place));
    else kv.removeItem(PLACE_KEY);
    run();
  } finally {
    if (before === null) kv.removeItem(PLACE_KEY);
    else kv.setItem(PLACE_KEY, before);
  }
}
