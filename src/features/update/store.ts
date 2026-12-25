import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { prefStore } from '@/lib/prefs';
import { buildNumber } from '@/platform/appInfo';
import { holdAppOutbox } from '@/sync/appOutbox';

import { fetchAppConfig } from './api/config';
import { createUpdateCheck, type UpdateCheck, type UpdateView } from './logic/check';
import { checkedBuild } from './logic/config';

let shared: UpdateCheck | null = null;

export function updateCheck(): UpdateCheck {
  shared ??= createUpdateCheck({
    store: prefStore,
    fetch: fetchAppConfig,
    build: () => checkedBuild(__DEV__, buildNumber(), process.env.EXPO_PUBLIC_DEV_BUILD_NUMBER),
    now: () => Date.now(),
    hold: holdAppOutbox,
  });
  return shared;
}

export function useUpdateView(): UpdateView {
  const check = updateCheck();
  return useSyncExternalStore(check.subscribe, check.get);
}

/** Mounted once at the root, before the outbox: asks in the background, never holds up the start. */
export function useUpdateCheck(): void {
  useEffect(() => {
    const check = updateCheck();
    check.onOpen();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') check.onOpen();
      else check.onLeave();
    });
    return () => {
      app.remove();
      check.onLeave();
    };
  }, []);
}

/** For tests: forget what the server said. */
export function resetUpdateCheckForTests(): void {
  shared?.onLeave();
  shared = null;
}
