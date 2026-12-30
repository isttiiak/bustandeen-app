import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';

import { EveningReminderSetting } from '@/features/notifications/components/EveningReminderSetting';
import { EveningReminder } from '@/features/notifications/hooks/useEveningReminderSync';
import { chooseEveningReminder, resetRemindersForTests } from '@/features/notifications/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// The evening reminder to fill in the trackers (owner, 2026-12-31).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

interface Waiting {
  content: { title: string; body?: string };
  trigger: Record<string, unknown>;
}
const { __phone: phone } = jest.requireMock('expo-notifications') as {
  __phone: {
    waiting: Map<string, Waiting>;
    shown: boolean;
    exact: boolean;
    canAskAgain: boolean;
    asked: number;
  };
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const waiting = () => phone.waiting.get('evening:daily');
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
const start = async () => {
  await render(
    <>
      <EveningReminder />
      <EveningReminderSetting />
    </>
  );
  await settle();
};

beforeEach(() => {
  setLang('en');
  Object.assign(phone, { shown: true, exact: true, canAskAgain: true, asked: 0 });
  phone.waiting.clear();
});
afterEach(() => resetRemindersForTests());

it('is off at first, then one alarm that repeats every day at 10:10 PM', async () => {
  await start();
  expect(waiting()).toBeUndefined();
  await press('remind-evening');
  expect(waiting()!.trigger).toMatchObject({
    type: 'daily',
    hour: 22,
    minute: 10,
    channelId: 'evening-reminder-2',
  });
  expect(waiting()!.content).toMatchObject({
    title: 'How was your day?',
    body: 'Take a moment to update your trackers.',
  });
  expect(phone.waiting.size).toBe(1);
  await press('remind-evening');
  expect(waiting()).toBeUndefined();
});

it('keeps another time, and a broken one is 10:10 PM again', async () => {
  chooseEveningReminder(true);
  await start();
  await press('remind-evening-1270');
  expect(waiting()!.trigger).toMatchObject({ hour: 21, minute: 10 });
  expect(phone.waiting.size).toBe(1);
  await screen.unmount();
  prefStore.setString(PREF_KEYS.notifEveningAt, 'x');
  await start();
  expect(waiting()!.trigger).toMatchObject({ hour: 22, minute: 10 });
});

it('is in Bangla when the app is', async () => {
  setLang('bn');
  chooseEveningReminder(true);
  await start();
  expect(waiting()!.content.title).toBe('আজকের দিনটি কেমন গেল?');
  expect(screen.getByText('১০:১০ PM')).toBeOnTheScreen();
});

it('asks the phone when it is turned on, and says when it may not be shown', async () => {
  phone.shown = false;
  await start();
  expect(phone.asked).toBe(0);
  await press('remind-evening');
  expect(phone.asked).toBe(1);
  expect(screen.getByTestId('remind-evening-blocked')).toBeOnTheScreen();
});

it('says that it can come late until the phone allows it on time', async () => {
  phone.exact = false;
  await start();
  expect(screen.queryByTestId('remind-evening-late')).toBeNull();
  await press('remind-evening');
  expect(screen.getByTestId('remind-evening-late')).toBeOnTheScreen();
});

it('knows nothing of Rayhanah days, the records or gender (rule 7)', () => {
  const file = readFileSync('src/features/notifications/hooks/useEveningReminderSync.ts', 'utf8');
  const code = file.replace(/\/\*[\s\S]*?\*\//g, '');
  expect(code).not.toMatch(/rayhanah|cycle|gender|salat|zikr|fasting/i);
});
