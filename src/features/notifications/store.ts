import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { reminderPermissions, type ReminderPermissions } from '@/platform/reminders';

import type { DayReminderSettings } from './logic/dayReminders';
import {
  MAX_SUHOOR,
  SUHOOR_LEADS,
  type PlannedReminder,
  type ReminderSettings,
  type SuhoorLead,
} from './logic/fastingReminders';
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

/** Minutes with commas ("30,60"); one number, or "0" for off, from before several could be chosen. */
const readSuhoor = () => prefStore.getString(PREF_KEYS.notifSuhoor) ?? '';
const suhoorOf = (raw: string): SuhoorLead[] => {
  const chosen = raw.split(',').map(Number);
  return SUHOOR_LEADS.filter((m) => chosen.includes(m)).slice(0, MAX_SUHOOR);
};
const readIftar = () => prefStore.getString(PREF_KEYS.notifIftar) === '1';

/** None: off. */
export function chooseSuhoorReminders(minutes: readonly SuhoorLead[]): void {
  prefStore.setString(PREF_KEYS.notifSuhoor, suhoorOf(minutes.join()).join());
  emit();
}

let nextSuhoor: PlannedReminder | null | undefined;
/** The next suhoor reminder that was set; null when none waits, undefined until the plan is made. */
export const useNextSuhoor = (): PlannedReminder | null | undefined =>
  useSyncExternalStore(subscribe, () => nextSuhoor);
export function suhoorPlanned(next: PlannedReminder | null | undefined): void {
  if (nextSuhoor?.id === next?.id && +(nextSuhoor?.fireAt ?? 0) === +(next?.fireAt ?? 0)) {
    if ((nextSuhoor === undefined) === (next === undefined)) return;
  }
  nextSuhoor = next;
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

/** The times the evening reminder can have, in minutes after midnight on the phone's clock: 9:10 to 11:10 PM. */
export const EVENING_TIMES = [
  21 * 60 + 10,
  21 * 60 + 40,
  22 * 60 + 10,
  22 * 60 + 40,
  23 * 60 + 10,
] as const;
/** 10:10 PM (owner, 2026-12-31). */
const EVENING_AT = 22 * 60 + 10;
const readEvening = () => prefStore.getString(PREF_KEYS.notifEvening) === '1';
const readEveningAt = () => {
  const saved = Number(prefStore.getString(PREF_KEYS.notifEveningAt));
  return EVENING_TIMES.find((m) => m === saved) ?? EVENING_AT;
};
/** The evening reminder to fill in the trackers. */
export function chooseEveningReminder(on: boolean): void {
  prefStore.setString(PREF_KEYS.notifEvening, on ? '1' : '0');
  emit();
}
export function chooseEveningTime(minutes: (typeof EVENING_TIMES)[number]): void {
  prefStore.setString(PREF_KEYS.notifEveningAt, String(minutes));
  emit();
}
export function useEveningReminder(): { on: boolean; at: number } {
  const on = useSyncExternalStore(subscribe, readEvening);
  const at = useSyncExternalStore(subscribe, readEveningAt);
  return { on, at };
}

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
  const raw = useSyncExternalStore(subscribe, readSuhoor);
  const suhoor = useMemo(() => suhoorOf(raw), [raw]);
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
  nextSuhoor = undefined;
  prefStore.remove(PREF_KEYS.notifSuhoor);
  prefStore.remove(PREF_KEYS.notifIftar);
  prefStore.remove(PREF_KEYS.notifMonth);
  prefStore.remove(PREF_KEYS.notifEvening);
  prefStore.remove(PREF_KEYS.notifEveningAt);
  Object.values(DAY_KEY).forEach((k) => prefStore.remove(k));
  prefStore.remove(PREF_KEYS.notifPrayers);
  prefStore.remove(PREF_KEYS.notifPrayersOff);
  emit();
}
