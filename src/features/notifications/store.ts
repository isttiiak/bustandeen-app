import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { reminderPermissions, type ReminderPermissions } from '@/platform/reminders';

import { SUHOOR_LEADS, type ReminderSettings, type SuhoorLead } from './logic/fastingReminders';

// The reminder choices and what the phone allows. This phone only, never synced (doc 07 1.1): each phone decides for
// itself. Both are off until the person turns one on, which is when the phone asks for its permission.

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const readSuhoor = (): SuhoorLead => {
  const n = Number(prefStore.getString(PREF_KEYS.notifSuhoor));
  return SUHOOR_LEADS.find((m) => m === n) ?? 0;
};
const readIftar = () => prefStore.getString(PREF_KEYS.notifIftar) === '1';

export function chooseSuhoorReminder(minutes: SuhoorLead): void {
  prefStore.setString(PREF_KEYS.notifSuhoor, String(minutes));
  emit();
}

export function chooseIftarReminder(on: boolean): void {
  prefStore.setString(PREF_KEYS.notifIftar, on ? '1' : '0');
  emit();
}

const readMonth = () => prefStore.getString(PREF_KEYS.notifMonth) === '1';
/** The evening reminder to say when a month began (`logic/monthReminder.ts`). */
export function chooseMonthReminder(on: boolean): void {
  prefStore.setString(PREF_KEYS.notifMonth, on ? '1' : '0');
  emit();
}
export const useMonthReminder = (): boolean => useSyncExternalStore(subscribe, readMonth);

export function useReminderSettings(): ReminderSettings {
  const suhoor = useSyncExternalStore(subscribe, readSuhoor);
  const iftar = useSyncExternalStore(subscribe, readIftar);
  return { suhoor, iftar };
}

let permissions: ReminderPermissions | null = null;

export async function refreshReminderPermissions(): Promise<void> {
  try {
    const next = await reminderPermissions();
    if (next.notifications === permissions?.notifications && next.exact === permissions?.exact) {
      return;
    }
    permissions = next;
    emit();
  } catch (e) {
    console.error('Reminder permissions not read', e instanceof Error ? e.name : 'unknown');
  }
}

/** What the phone allows, read again on each return to the app (the person may come from its settings); null until
 *  first read. */
export function useReminderPermissions(): ReminderPermissions | null {
  useEffect(() => {
    void refreshReminderPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshReminderPermissions();
    });
    return () => sub.remove();
  }, []);
  return useSyncExternalStore(subscribe, () => permissions);
}

/** For tests. */
export function resetRemindersForTests(): void {
  permissions = null;
  prefStore.remove(PREF_KEYS.notifSuhoor);
  prefStore.remove(PREF_KEYS.notifIftar);
  prefStore.remove(PREF_KEYS.notifMonth);
  emit();
}
