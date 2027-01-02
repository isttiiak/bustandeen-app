import { keptFrom, setReminders, reminderPermissions } from '@/platform/reminders';

// Each kind of reminder has its own vibration (owner, 2026-12-31), on a new Android channel, since Android never changes
// one that exists. What the person chose for the older channel is kept.

interface Channel {
  id?: string;
  importance: number;
  enableVibrate?: boolean;
  vibrationPattern?: number[];
}
const library = jest.requireMock('expo-notifications') as {
  __phone: { channels: Map<string, Channel>; waiting: Map<string, unknown> };
  getNotificationChannelAsync: (id: string) => Promise<Channel | null>;
};
const { channels, waiting } = library.__phone;
const tomorrow = () => new Date(Date.now() + 86_400_000);
const set = (group: 'prayer' | 'fasting' | 'days' | 'month' | 'evening') =>
  setReminders(group, [{ id: 'x', fireAt: tomorrow(), title: 'x' }], { channelName: 'Name' });

beforeEach(() => {
  channels.clear();
  waiting.clear();
  library.getNotificationChannelAsync = async (id) => channels.get(id) ?? null;
});

it('is firm for a salat, longest for suhoor and iftar, and one soft buzz for the rest', async () => {
  for (const g of ['prayer', 'fasting', 'days', 'month', 'evening'] as const) await set(g);
  const buzz = (id: string) => channels.get(id)?.vibrationPattern;
  expect(buzz('prayer-reminders-2')).toEqual([0, 350, 200, 350]);
  expect(buzz('fasting-reminders-2')).toEqual([0, 500, 200, 500, 200, 500]);
  for (const id of ['day-reminders-2', 'month-reminders-2', 'evening-reminder-2'])
    expect(buzz(id)).toEqual([0, 300]);
  for (const c of channels.values())
    expect(c).toMatchObject({ enableVibrate: true, importance: 6 });
});

it('takes the place of the older channel, and one that was turned off stays off', async () => {
  channels.set('prayer-reminders', { importance: 2 });
  channels.set('fasting-reminders', { importance: 4 });
  expect((await reminderPermissions()).muted).toEqual({ prayer: true, fasting: false });
  await set('prayer');
  await set('fasting');
  expect([...channels.keys()]).toEqual(['prayer-reminders-2', 'fasting-reminders-2']);
  expect(channels.get('prayer-reminders-2')?.importance).toBe(2);
  expect(channels.get('fasting-reminders-2')?.importance).toBe(4);
  expect((await reminderPermissions()).muted).toEqual({ prayer: true, fasting: false });
});

it('a first channel had no vibration because the app made it so: the new one vibrates (G11)', async () => {
  channels.set('prayer-reminders', {
    id: 'prayer-reminders',
    importance: 6,
    enableVibrate: false,
  });
  await set('prayer');
  expect(channels.get('prayer-reminders-2')).toMatchObject({
    enableVibrate: true,
    vibrationPattern: [0, 350, 200, 350],
  });
});

it('vibration turned off on a later channel is the choice of the person, and stays off (G11)', async () => {
  const off = { importance: 4, enableVibrate: false };
  expect(keptFrom({ id: 'prayer-reminders-2', ...off })).toEqual(off);
  expect(keptFrom({ id: 'prayer-reminders-2', importance: 6, enableVibrate: true })).toEqual({
    importance: 6,
    enableVibrate: true,
  });
  expect(keptFrom(null)).toEqual({ importance: 6, enableVibrate: true });
  // Setting the reminders again does not turn it on either.
  channels.set('prayer-reminders-2', { id: 'prayer-reminders-2', ...off });
  await set('prayer');
  expect(channels.get('prayer-reminders-2')).toMatchObject(off);
});
