import { useEffect } from 'react';
import { AppState } from 'react-native';

import { authStore } from '@/features/auth/store';
import { calendarStore } from '@/features/events/store';
import { bumpPrayerSettings } from '@/features/prayer-times/settingsStore';
import { zikrStore } from '@/features/zikr/store';
import { showSavedLang } from '@/lib/i18n';
import { asApp, PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';
import { uiPrefs } from '@/lib/uiPrefs';
import { appOutbox, queueAccount, syncAccount } from '@/sync/appOutbox';
import { createPrefsSync, type PrefsSync } from '@/sync/prefsSync';
import { answerSettingsFresh } from '@/sync/settingsFresh';
import { showSavedTheme } from '@/theme/ThemeProvider';

import { fetchPrefs } from './api/prefs';

// Connects the synced settings to the sign-in, the outbox and what is on screen.

const K = PREF_KEYS;

/** Whoever holds a setting in memory reads it again. Home sections, the salat tasbih, discreet mode and the
 *  Quran's view, size and last place follow `subscribePrefs` themselves. A new prayer method also plans the reminders again (`usePrayerSettingsRev`). */
function show(keys: ReadonlySet<string>): void {
  const any = (...of: string[]) => of.some((k) => keys.has(k));
  if (any(K.themeMode)) showSavedTheme();
  if (any(K.lang)) showSavedLang();
  if (any(K.reduceMotion, K.vibration)) uiPrefs.reload();
  if (any(K.tasbihMode, K.tasbihTarget, K.zikrHidden)) zikrStore().reloadPrefs();
  if (any(K.asrMadhab, K.calcMethod)) bumpPrayerSettings();
  if (
    any(K.calendarLayers, K.calendarGrid, K.calendarWeekStart, K.calendarWeekend, K.calendarShow)
  ) {
    calendarStore.reload();
  }
}

let shared: PrefsSync | null = null;

function prefsSync(): PrefsSync {
  shared ??= createPrefsSync({
    store: prefStore,
    outbox: appOutbox,
    signedIn: () => (authStore().get().status === 'loading' ? undefined : queueAccount()),
    account: syncAccount,
    fetch: fetchPrefs,
    now: () => Date.now(),
    inFront: () => AppState.currentState !== 'background',
    asApp,
    onChanged: show,
  });
  return shared;
}

// At load, not at mount: the first screens read before the root's effects run.
answerSettingsFresh((uid) => prefsSync().fresh(uid));

/** Puts a change of a moment ago in the outbox now, so the sign-out dialog counts it. */
export const queueSettingsNow = (): Promise<void> => prefsSync().queueNow();

/** Mounted once at the root. */
export function usePrefsSync(): void {
  useEffect(() => {
    const sync = prefsSync();
    const stopPrefs = subscribePrefs(sync.changed);
    const stopAuth = authStore().subscribe(sync.onAuth);
    sync.onAuth();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background') sync.onLeave();
      if (state === 'active') sync.onReturn();
      else void sync.queueNow();
    });
    return () => {
      stopPrefs();
      stopAuth();
      app.remove();
      sync.stop();
    };
  }, []);
}
