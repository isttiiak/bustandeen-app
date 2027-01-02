import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { queueSettingsNow } from '@/features/settings/prefsSync';
import { ownedKey, useCacheOwner } from '@/lib/query';
import { asApp, PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';

import type { HerDays } from '../api/excused';
import { CYCLE_DOMAIN } from '../logic/writes';
import { useDiscreet } from './useRayhanahExcuse';

// Her two choices about what others may see (P8-07). They follow her account, as on the website.

type ChoiceState = [on: boolean, set: (on: boolean) => void];

const useSaved = (key: string): boolean =>
  useSyncExternalStore(subscribePrefs, () => prefStore.getString(key) === '1');

/** Her choice is sent also when this phone already had that value: the account may hold another one. */
function choose(key: string, on: boolean): void {
  const value = on ? '1' : '0';
  if (prefStore.getString(key) === value) asApp(() => prefStore.remove(key));
  prefStore.setString(key, value);
}

/** Discreet mode, and a way to change it. */
export function useDiscreetChoice(): ChoiceState {
  const qc = useQueryClient();
  const owner = useCacheOwner();
  const on = useDiscreet();
  const set = useCallback(
    (next: boolean) => {
      choose(PREF_KEYS.discreetMode, next);
      // The copy read with her days holds the old answer, which would keep it on.
      if (owner)
        for (const q of qc
          .getQueryCache()
          .findAll({ queryKey: ownedKey(owner, CYCLE_DOMAIN, 'excuse') })) {
          const old = q.state.data as HerDays | undefined;
          // Her days themselves were not read again, so the copy keeps its time (`useExcuseReadSince`).
          if (old)
            qc.setQueryData<HerDays>(
              q.queryKey,
              { ...old, discreet: next },
              { updatedAt: q.state.dataUpdatedAt }
            );
        }
      void queueSettingsNow();
    },
    [qc, owner]
  );
  return [on, set];
}

/** On until she turns it off (owner, 2027-01-03). The website starts with it off; a choice made there counts here too. */
const useFlowersOn = (): boolean =>
  useSyncExternalStore(
    subscribePrefs,
    () => prefStore.getString(PREF_KEYS.calendarFlowers) !== '0'
  );

export function useCalendarFlowersChoice(): ChoiceState {
  const on = useFlowersOn();
  const set = useCallback((next: boolean) => {
    choose(PREF_KEYS.calendarFlowers, next);
    void queueSettingsNow();
  }, []);
  return [on, set];
}

/** Fertile days on her own calendar: off at first. This choice stays on this phone. */
export function useFertileDaysChoice(): ChoiceState {
  const on = useSaved(PREF_KEYS.fertileDays);
  const set = useCallback(
    (next: boolean) => prefStore.setString(PREF_KEYS.fertileDays, next ? '1' : '0'),
    []
  );
  return [on, set];
}

/** Whether the prayer calendar marks her excused days: her choice, on at first. Discreet mode always hides them. */
export function useCalendarFlowers(): boolean {
  const on = useFlowersOn();
  return !useDiscreet() && on;
}
