import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { calendarDays } from '@bustandeen/core';
import { render, screen } from '@testing-library/react-native';

import { todayEvents, upcoming } from '@/features/events/data/source';
import { EventsScreen } from '@/features/events/screens/EventsScreen';
import * as days from '@/lib/days';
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
jest.mock('@/lib/days', () => ({
  ...jest.requireActual('@/lib/days'),
  calendarDay: jest.fn(),
  islamicDay: jest.fn(),
}));

const actual = jest.requireActual<typeof days>('@/lib/days');
const dayOf = calendarDays({ manual: false, userOffset: 0, country: null, records: [] });

it.each([
  [new Date(2026, 10, 29, 0, 0), '2026-11-29'],
  [new Date(2026, 10, 29, 3, 30), '2026-11-29'], // before Fajr: not the day before
  [new Date(2026, 10, 29, 23, 59), '2026-11-29'],
  [new Date(2026, 11, 31, 23, 59), '2026-12-31'],
])('without a place every day is the phone calendar date (%s)', (now, ymd) => {
  expect(actual.calendarDay(now)).toBe(ymd);
  expect(actual.islamicDay(now)).toBe(ymd);
  expect(actual.counterDay(now)).toBe(ymd);
});

it('after Maghrib only the Hijri date moves on: the English and Bengali dates stay', async () => {
  jest.mocked(days.calendarDay).mockReturnValue('2026-11-29');
  jest.mocked(days.islamicDay).mockReturnValue('2026-11-30');
  await render(
    <ToastProvider>
      <EventsScreen />
    </ToastProvider>
  );
  expect(
    screen.getByLabelText(/^20 Jumādā al-Ākhirah 1448 AH, .*29 November 2026, ১৪ অগ্রহায়ণ/)
  ).toBeTruthy();
});

describe('after Maghrib (rule 5: Islamic events follow the Islamic day)', () => {
  const bd = { country: 'BD', show: { islamic: true, holiday: true, national: true } };
  const ids = (civil: string, islamic: string) =>
    todayEvents(dayOf, { civil, islamic }, bd).map((e) => (e.type === 'islamic' ? e.id : e.type));

  it('Thursday evening is Friday, and Friday evening is not', () => {
    expect(ids('2026-12-03', '2026-12-04')).toContain('friday');
    expect(ids('2026-12-04', '2026-12-05')).not.toContain('friday');
  });
  it('a national day and a holiday stay until midnight', () => {
    expect(ids('2026-12-16', '2026-12-17')).toContain('holiday');
    expect(ids('2026-12-14', '2026-12-15')).toContain('national');
    expect(ids('2026-12-15', '2026-12-16')).not.toContain('holiday');
    expect(ids('2026-12-13', '2026-12-14')).not.toContain('national');
  });
  it("mid-Sha'ban is Today from Maghrib on the 22nd, and gone from Maghrib on the 23rd", () => {
    expect(ids('2027-01-22', '2027-01-22')).not.toContain('shab_e_barat');
    expect(ids('2027-01-22', '2027-01-23')).toContain('shab_e_barat');
    expect(ids('2027-01-23', '2027-01-23')).toContain('shab_e_barat');
    expect(ids('2027-01-23', '2027-01-24')).not.toContain('shab_e_barat');
  });
  it('an event is never both Today and coming, and each kind counts from its own day', () => {
    const soon = (civil: string, islamic: string) => upcoming(dayOf, { civil, islamic }, bd);
    const barat = (rows: ReturnType<typeof soon>) =>
      rows.find((r) => r.event.type === 'islamic' && r.event.id === 'shab_e_barat')?.daysAway;
    expect(barat(soon('2027-01-21', '2027-01-21'))).toBe(2);
    expect(barat(soon('2027-01-21', '2027-01-22'))).toBe(1);
    expect(barat(soon('2027-01-22', '2027-01-23'))).toBeUndefined();
    const victory = soon('2026-12-15', '2026-12-16').find((r) => r.event.type === 'holiday');
    expect(victory).toMatchObject({ ymd: '2026-12-16', daysAway: 1 });
  });
  it('the tab lists Friday and says the date changed', async () => {
    jest.mocked(days.calendarDay).mockReturnValue('2026-12-03');
    jest.mocked(days.islamicDay).mockReturnValue('2026-12-04');
    await render(
      <ToastProvider>
        <EventsScreen />
      </ToastProvider>
    );
    expect(screen.getByLabelText(/^24 Jumādā al-Ākhirah 1448 AH, Thursday/)).toBeTruthy();
    expect(screen.queryByText('No special day today')).toBeNull();
    expect(screen.getByText(/^Date changed: 24 /)).toBeTruthy();
    expect(screen.queryByText(/at midnight here/)).toBeNull();
  });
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
