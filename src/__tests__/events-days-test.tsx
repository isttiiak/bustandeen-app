import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react-native';

import * as source from '@/features/events/data/source';
import { EventsScreen } from '@/features/events/screens/EventsScreen';
import { ToastProvider } from '@/ui/Overlays';

// CLAUDE.md rule 5: the Today's tab has a calendar date and an Islamic day, and never the counter day.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/features/events/data/source', () => ({
  ...jest.requireActual('@/features/events/data/source'),
  civilToday: jest.fn(),
  islamicToday: jest.fn(),
}));

const actual = jest.requireActual<typeof source>('@/features/events/data/source');

it.each([
  [new Date(2026, 10, 29, 0, 0), '2026-11-29'],
  [new Date(2026, 10, 29, 3, 30), '2026-11-29'], // before Fajr: not the day before
  [new Date(2026, 10, 29, 23, 59), '2026-11-29'],
  [new Date(2026, 11, 31, 23, 59), '2026-12-31'],
])('without a place both days are the phone calendar date (%s)', (now, ymd) => {
  expect(actual.civilToday(now)).toBe(ymd);
  expect(actual.islamicToday(now)).toBe(ymd);
});

it('after Maghrib only the Hijri date moves on: the English and Bengali dates stay', async () => {
  jest.mocked(source.civilToday).mockReturnValue('2026-11-29');
  jest.mocked(source.islamicToday).mockReturnValue('2026-11-30');
  await render(
    <ToastProvider>
      <EventsScreen />
    </ToastProvider>
  );
  expect(
    screen.getByLabelText(/^20 Jumādā al-Ākhirah 1448 AH, .*29 November 2026, ১৪ অগ্রহায়ণ/)
  ).toBeTruthy();
});

it('nothing here reads the counter day or the day setting', () => {
  const root = join(__dirname, '../features/events');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) =>
    /\.tsx?$/.test(f)
  );
  expect(files.length).toBeGreaterThan(10);
  for (const f of files) {
    const code = readFileSync(join(root, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    expect([f, code.match(/zikrToday|TrackingDay|counterDay|dayStart/i)]).toEqual([f, null]);
  }
});
