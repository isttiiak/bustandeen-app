import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  deleteNotificationChannelAsync,
  getAllScheduledNotificationsAsync,
  getExactAlarmPermissionsAsync,
  getNotificationChannelAsync,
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
  /** Kinds of reminder the person turned off by themself in the phone's settings (their Android channel). */
  muted: { fasting: boolean; prayer: boolean };
}

/** Every day at this time of the phone's clock. */
export interface DailyTime {
  hour: number;
  minute: number;
}

export interface Reminder {
  id: string;
  fireAt: Date | DailyTime;
  title: string;
  body?: string;
}

/** Vibration of a reminder, in milliseconds: wait, buzz, wait, buzz. Firm for a salat, longest where a time runs out (suhoor),
 *  one soft buzz for what can wait. A phone on silent without vibration, or on Do not disturb, stays still. */
const FIRM = [0, 350, 200, 350];
const LONG = [0, 500, 200, 500, 200, 500];
const SOFT = [0, 300];

/** Each kind of reminder has its own Android channel, which the person can turn off by itself, and its own ids, so
 *  setting one kind never touches another. On the screen a new prayer or fasting one takes the place of its older ones
 *  (modules/bustan-reminders). Android never changes the vibration of a channel that exists, so another one needs a new
 *  channel id: `before` is the one it takes over from. */
const GROUPS = {
  fasting: {
    channel: 'fasting-reminders-2',
    before: 'fasting-reminders',
    prefix: 'fasting:',
    toTheMinute: true,
    vibration: LONG,
  },
  month: {
    channel: 'month-reminders-2',
    before: 'month-reminders',
    prefix: 'month:',
    toTheMinute: false,
    vibration: SOFT,
  },
  days: {
    channel: 'day-reminders-2',
    before: 'day-reminders',
    prefix: 'days:',
    toTheMinute: false,
    vibration: SOFT,
  },
  evening: {
    channel: 'evening-reminder-2',
    before: 'evening-reminder',
    prefix: 'evening:',
    toTheMinute: false,
    vibration: SOFT,
  },
  prayer: {
    channel: 'prayer-reminders-2',
    before: 'prayer-reminders',
    prefix: 'prayer:',
    toTheMinute: true,
    vibration: FIRM,
  },
} as const;
export type ReminderGroup = keyof typeof GROUPS;

// Also shown while the app is open; without a handler the library drops them then.
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const channelOf = async ({ channel, before }: (typeof GROUPS)[ReminderGroup]) =>
  (await getNotificationChannelAsync(channel)) ?? (await getNotificationChannelAsync(before));

const isMuted = async (group: ReminderGroup) =>
  (await channelOf(GROUPS[group]))?.importance === AndroidImportance.NONE;

export async function reminderPermissions(): Promise<ReminderPermissions> {
  const [shown, exact, fasting, prayer] = await Promise.all([
    getPermissionsAsync(),
    getExactAlarmPermissionsAsync(),
    isMuted('fasting'),
    isMuted('prayer'),
  ]);
  return {
    notifications: shown.granted ? 'granted' : shown.canAskAgain ? 'ask' : 'blocked',
    exact: exact.granted,
    muted: { fasting, prayer },
  };
}

/** The phone's own question; only from the person turning a reminder on. Android 13+ asks only once a channel exists. */
export async function askNotifications(group: ReminderGroup, channelName: string): Promise<void> {
  await ensureChannel(group, channelName);
  await requestPermissionsAsync();
}

/** Opens Android's "Alarms & reminders" setting and waits for the person to come back. */
export async function askExactAlarms(): Promise<void> {
  await requestExactAlarmPermissionsAsync();
}

/** What a new channel takes over from the one before it: what the person chose on this phone (off, quieter, no vibration).
 *  The first channels, without a number, were made without vibration by the app itself (before D66), and Android does not
 *  say who turned it off: "no vibration" there is nobody's choice, and keeping it would silence everyone who updates. */
export function keptFrom(
  old: { id: string; importance: AndroidImportance; enableVibrate: boolean } | null
): { importance: AndroidImportance; enableVibrate: boolean } {
  return {
    importance: old?.importance ?? AndroidImportance.HIGH,
    enableVibrate: old && /-\d+$/.test(old.id) ? old.enableVibrate : true,
  };
}

async function ensureChannel(group: ReminderGroup, name: string): Promise<void> {
  const { channel, before, vibration } = GROUPS[group];
  // Android itself keeps the person's choice for a channel that exists.
  await setNotificationChannelAsync(channel, {
    name,
    vibrationPattern: [...vibration],
    ...keptFrom(await channelOf(GROUPS[group])),
  });
  await deleteNotificationChannelAsync(before);
}

let last: Promise<void> = Promise.resolve();
/** The newest call of each group: an older one that is still setting its reminders stops. */
const newest = new Map<ReminderGroup, number>();
/** What this run of the app has set, by id. Not read from the library: it still lists the reminders that Android dropped
 *  when the app was stopped or the exact-alarm permission was taken away. Both end the app, so each start sets all. */
const setHere = new Map<string, string>();

const listeners = new Set<(group: ReminderGroup) => void>();
/** Runs after the waiting reminders of a group were set. */
export function onRemindersSet(listener: (group: ReminderGroup) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The ids that wait in a group. */
export async function waitingReminders(group: ReminderGroup): Promise<string[]> {
  const { prefix } = GROUPS[group];
  return (await getAllScheduledNotificationsAsync())
    .filter((r) => r.identifier.startsWith(prefix))
    .map((r) => r.identifier.slice(prefix.length));
}

const schedule = (group: ReminderGroup, identifier: string, r: Omit<Reminder, 'id'>) => {
  const how = {
    channelId: GROUPS[group].channel,
    // Some phones hold an ordinary exact alarm back by minutes to save battery, never an alarm clock's (owner's phone test
    // of build 012). The phone shows its alarm icon while one waits. Without the permission it is an ordinary one.
    delivery: GROUPS[group].toTheMinute ? 'alarmClock' : 'bestEffort',
  } as const;
  return scheduleNotificationAsync({
    identifier,
    content: {
      title: r.title,
      body: r.body,
      sound: true,
      // Each kind is a group of its own. Without one Android 16 puts them in one group by itself and makes every new one
      // silent: suhoor came without a sound while Isha was still on the screen (measured 2026-12-30).
      threadIdentifier: GROUPS[group].channel,
    },
    trigger:
      r.fireAt instanceof Date
        ? { type: SchedulableTriggerInputTypes.DATE, date: r.fireAt, ...how }
        : { type: SchedulableTriggerInputTypes.DAILY, ...r.fireAt, ...how },
  });
};

/** One reminder in a few seconds, to see and hear that they arrive. Setting a group never takes it away. */
export async function sendTestReminder(
  group: ReminderGroup,
  channelName: string,
  text: { title: string; body: string },
  seconds: number
): Promise<void> {
  await ensureChannel(group, channelName);
  await schedule(group, `test:${group}`, {
    ...text,
    fireAt: new Date(Date.now() + seconds * 1000),
  });
}

/**
 * Makes the waiting reminders of a group exactly these. One change at a time, so two quick ones cannot mix. All are set again even
 * when unchanged: one set before the exact-alarm permission stays inexact until then. `keep`: the person's fasts could
 * not be read, so a reminder that is not in the list is left alone where this says so. `unlessSet`, for a long list: one
 * that this run of the app already set, with the same words, time and exactness, is left as it is.
 */
export function setReminders(
  group: ReminderGroup,
  reminders: readonly Reminder[],
  {
    channelName,
    keep,
    unlessSet,
  }: { channelName: string; keep?: (id: string) => boolean; unlessSet?: { exact: boolean } }
): Promise<void> {
  const { prefix } = GROUPS[group];
  const turn = (newest.get(group) ?? 0) + 1;
  newest.set(group, turn);
  const run = last.then(async () => {
    if (newest.get(group) !== turn) return;
    const wanted = new Set(reminders.map((r) => prefix + r.id));
    const waiting = new Set<string>();
    for (const { identifier } of await getAllScheduledNotificationsAsync()) {
      if (!identifier.startsWith(prefix)) continue;
      if (wanted.has(identifier) || keep?.(identifier.slice(prefix.length))) {
        waiting.add(identifier);
        continue;
      }
      await cancelScheduledNotificationAsync(identifier);
      setHere.delete(identifier);
    }
    if (reminders.length > 0) await ensureChannel(group, channelName);
    for (const r of reminders) {
      if (newest.get(group) !== turn) return;
      const identifier = prefix + r.id;
      const content = JSON.stringify([r.fireAt, r.title, r.body, unlessSet?.exact]);
      if (unlessSet && waiting.has(identifier) && setHere.get(identifier) === content) continue;
      await schedule(group, identifier, r);
      setHere.set(identifier, content);
    }
    listeners.forEach((l) => l(group));
  });
  last = run.catch(() => undefined);
  return run;
}
