import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getExactAlarmPermissionsAsync,
  getPermissionsAsync,
  requestExactAlarmPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';

// The phone's side of local reminders (D40, D43). Local only: no push token is ever asked for, and
// `plugins/withoutPushMessaging` takes remote push out of the build (rule 8). The library keeps the waiting reminders
// and sets them again after a restart or an app update; exact when the phone allows it, else up to an hour late
// (P7-09).

export interface ReminderPermissions {
  /** `ask`: the phone would still show its question. `blocked`: only its settings can change it. */
  notifications: 'granted' | 'ask' | 'blocked';
  exact: boolean;
}

export interface Reminder {
  id: string;
  fireAt: Date;
  title: string;
  body?: string;
}

const CHANNEL = 'fasting-reminders';
/** Ids of the reminders this file owns. */
const PREFIX = 'fasting:';

// Also shown while the app is open; without a handler the library drops them then.
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function reminderPermissions(): Promise<ReminderPermissions> {
  const [shown, exact] = await Promise.all([
    getPermissionsAsync(),
    getExactAlarmPermissionsAsync(),
  ]);
  return {
    notifications: shown.granted ? 'granted' : shown.canAskAgain ? 'ask' : 'blocked',
    exact: exact.granted,
  };
}

/** The phone's own question; only from the person turning a reminder on. Android 13+ asks only once a channel exists. */
export async function askNotifications(channelName: string): Promise<void> {
  await ensureChannel(channelName);
  await requestPermissionsAsync();
}

/** Opens Android's "Alarms & reminders" setting and waits for the person to come back. */
export async function askExactAlarms(): Promise<void> {
  await requestExactAlarmPermissionsAsync();
}

const ensureChannel = (name: string) =>
  setNotificationChannelAsync(CHANNEL, { name, importance: AndroidImportance.HIGH });

let last: Promise<void> = Promise.resolve();

/**
 * Makes the waiting reminders exactly these. One change at a time, so two quick ones cannot mix. All are set again even
 * when unchanged: one set before the exact-alarm permission stays inexact until then. `keep`: the person's fasts could
 * not be read, so a reminder that is not in the list is left alone where this says so.
 */
export function setReminders(
  reminders: readonly Reminder[],
  { channelName, keep }: { channelName: string; keep?: (id: string) => boolean }
): Promise<void> {
  const run = last.then(async () => {
    const wanted = new Set(reminders.map((r) => PREFIX + r.id));
    for (const { identifier } of await getAllScheduledNotificationsAsync()) {
      if (!identifier.startsWith(PREFIX) || wanted.has(identifier)) continue;
      if (keep?.(identifier.slice(PREFIX.length))) continue;
      await cancelScheduledNotificationAsync(identifier);
    }
    if (reminders.length === 0) return;
    await ensureChannel(channelName);
    for (const r of reminders) {
      await scheduleNotificationAsync({
        identifier: PREFIX + r.id,
        content: { title: r.title, body: r.body, sound: true },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: r.fireAt,
          channelId: CHANNEL,
        },
      });
    }
  });
  last = run.catch(() => undefined);
  return run;
}
