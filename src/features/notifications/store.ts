import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { reminderPermissions, type ReminderPermissions } from '@/platform/reminders';

import type { DayReminderSettings } from './logic/dayReminders';
import { SUHOOR_LEADS, type ReminderSettings, type SuhoorLead } from './logic/fastingReminders';
import { PRAYERS, type Prayer } from './logic/prayerReminders';

// The reminder choices and what the phone allows. This phone only, never synced (doc 07 1.1): each phone decides for
// itself. All are off until the person turns one on, which is when the phone asks for its permission.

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

const DAY_KEY = {
  monThu: PREF_KEYS.notifMonThu,
  oddNights: PREF_KEYS.notifOddNights,
  eid: PREF_KEYS.notifEid,
} as const satisfies Record<keyof DayReminderSettings, string>;
export type DayReminder = keyof DayReminderSettings;

export function chooseDayReminder(kind: DayReminder, on: boolean): void {
  prefStore.setString(DAY_KEY[kind], on ? '1' : '0');
  emit();
}

const readDay = (kind: DayReminder) => () => prefStore.getString(DAY_KEY[kind]) === '1';
const readMonThu = readDay('monThu');
const readOddNights = readDay('oddNights');
const readEid = readDay('eid');
/** The reminders for Mondays and Thursdays, the odd nights and Eid (`logic/dayReminders.ts`). */
export function useDayReminders(): DayReminderSettings {
  const monThu = useSyncExternalStore(subscribe, readMonThu);
  const oddNights = useSyncExternalStore(subscribe, readOddNights);
  const eid = useSyncExternalStore(subscribe, readEid);
  return { monThu, oddNights, eid };
}

export function useReminderSettings(): ReminderSettings {
  const suhoor = useSyncExternalStore(subscribe, readSuhoor);
  const iftar = useSyncExternalStore(subscribe, readIftar);
  return { suhoor, iftar };
}

const readPrayersOn = () => prefStore.getString(PREF_KEYS.notifPrayers) === '1';
const readPrayersOff = () => prefStore.getString(PREF_KEYS.notifPrayersOff) ?? '';

/** The main switch. The prayers chosen under it are remembered while it is off. */
export function choosePrayerReminders(on: boolean): void {
  prefStore.setString(PREF_KEYS.notifPrayers, on ? '1' : '0');
  emit();
}

export function choosePrayerReminder(prayer: Prayer, on: boolean): void {
  const off = new Set(readPrayersOff().split(','));
  if (on) off.delete(prayer);
  else off.add(prayer);
  prefStore.setString(PREF_KEYS.notifPrayersOff, PRAYERS.filter((p) => off.has(p)).join());
  emit();
}

/** Whether prayer reminders are on, and for which prayers: all five until the person takes one out. */
export function usePrayerReminders(): { on: boolean; prayers: readonly Prayer[] } {
  const on = useSyncExternalStore(subscribe, readPrayersOn);
  const off = useSyncExternalStore(subscribe, readPrayersOff);
  const prayers = useMemo(() => PRAYERS.filter((p) => !off.split(',').includes(p)), [off]);
  return { on, prayers };
}

let permissions: ReminderPermissions | null = null;

export async function refreshReminderPermissions(): Promise<void> {
  try {
    const next = await reminderPermissions();
    if (JSON.stringify(next) === JSON.stringify(permissions)) return;
    permissions = next;
    emit();
  } catch (e) {
    console.error('Reminder permissions not read', e instanceof Error ? e.name : 'unknown');
  }
}

/** What the phone allowed when last read. */
export const reminderPermissionsNow = (): ReminderPermissions | null => permissions;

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
  Object.values(DAY_KEY).forEach((k) => prefStore.remove(k));
  prefStore.remove(PREF_KEYS.notifPrayers);
  prefStore.remove(PREF_KEYS.notifPrayersOff);
  emit();
}
