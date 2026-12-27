import { useMemo, useSyncExternalStore } from 'react';

import { useCacheOwner } from '@/lib/query';
import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';

import { savedTrip, type Trip } from '../logic/trip';

/** The signed-in account's journey as this phone last read it, also offline; redrawn when it changes. */
export function useTrip(): Trip | null {
  const owner = useCacheOwner();
  const raw = useSyncExternalStore(subscribePrefs, () => prefStore.getString(PREF_KEYS.musafir));
  const uid = useSyncExternalStore(subscribePrefs, () => prefStore.getString(PREF_KEYS.prefsUid));
  // `raw` and `uid` are what `savedTrip` reads from storage, outside React.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  return useMemo(() => (owner ? savedTrip(owner) : null), [owner, raw, uid]);
}
