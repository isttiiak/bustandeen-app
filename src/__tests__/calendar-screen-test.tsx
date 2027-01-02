import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { CalendarScreen } from '@/features/events/screens/CalendarScreen';
import { CalendarSettingsScreen } from '@/features/events/screens/CalendarSettingsScreen';
import { calendarStore } from '@/features/events/store';
import { chooseHijri } from '@/features/hijri/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { ToastProvider } from '@/ui/Overlays';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
// A guest: choices stay on this phone.
jest.mock('@/features/auth/store', () => ({
  authStore: () => ({ get: () => ({ status: 'guest', user: null }), subscribe: () => () => true }),
}));
jest.mock('@/lib/api', () => ({ api: { request: jest.fn() } }));
let mockParams: Record<string, string> = {};
const CALENDAR_KEYS = [
  'calendarLayers',
  'calendarGrid',
  'calendarWeekStart',
  'calendarWeekend',
  'calendarShow',
] as const;
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({
    back: mockBack,
    push: mockPush,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack,
  }),
}));

const show = async (params: Record<string, string>) => {
  mockParams = { now: '2026-11-29', country: 'BD', ...params };
  await render(
    <ToastProvider>
      <CalendarScreen />
    </ToastProvider>
  );
};

beforeEach(async () => {
  for (const k of CALENDAR_KEYS) prefStore.remove(PREF_KEYS[k]);
  await act(async () => calendarStore.reload());
  mockCanGoBack = true;
  jest.clearAllMocks();
  await act(async () => setLang('en'));
});

describe('calendar month page', () => {
  it('shows the month of today, and every day reads its dates and events', async () => {
    await show({});
    expect(screen.getByText('November 2026')).toBeTruthy();
    const today = screen.getByLabelText(
      /^Today, Sunday.* 29 November 2026, 19 Jumādā al-Ākhirah, ১৪ অগ্রহায়ণ/
    );
    expect(today.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByLabelText(/21 November 2026.*Weekend, Armed Forces Day$/)).toBeTruthy();
    // Weekly days are left out of the grid, as on the website.
    expect(screen.getByLabelText(/27 November 2026, .*Weekend$/)).toBeTruthy();
  });

  it('opens on the asked day, and ignores one outside the years shown', async () => {
    await show({ d: '2026-12-16' });
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(
      screen.getByLabelText(/16 December 2026.*Victory Day$/).props.accessibilityState
    ).toMatchObject({ selected: true });
  });
  it('a coming Eid al-Fitr is only expected; one gone by keeps its plain name', async () => {
    await show({ d: '2027-03-09' });
    expect(
      screen.getByLabelText(
        /9 March 2027, 30 Ramaḍān or 1 Shawwāl.*Eid al-Fiṭr \(expected\), Eid al-Fitr holiday$/
      )
    ).toBeTruthy();
    await screen.unmount();
    // While today may be Eid, yesterday is not called Eid either; once it is over, the forecast stands.
    await show({ now: '2027-03-10', d: '2027-03-09' });
    expect(
      screen.getByLabelText(/9 March 2027, 30 Ramaḍān or 1 .*\(expected\), Eid al-Fitr holiday$/)
    ).toBeTruthy();
    expect(screen.getByLabelText(/10 March 2027, 1 or 2 Shawwāl/)).toBeTruthy();
    await screen.unmount();
    await show({ now: '2027-03-11', d: '2027-03-09' });
    expect(screen.queryByLabelText(/9 March 2027.*expected/)).toBeNull();
    await screen.unmount();
    await show({ d: '2026-03-20' });
    expect(screen.getByLabelText(/20 March 2026, 1 Shawwāl.*Eid al-Fiṭr/)).toBeTruthy();
    expect(screen.queryByLabelText(/20 March 2026.*expected/)).toBeNull();
  });
  it('falls back to today for a day outside the years shown', async () => {
    await show({ d: '2035-01-01' });
    expect(screen.getByText('November 2026')).toBeTruthy();
  });

  it('moves when a link asks for another day while the page is open', async () => {
    mockParams = { now: '2026-11-29', country: 'BD', d: '2026-12-16' };
    const view = await render(
      <ToastProvider>
        <CalendarScreen />
      </ToastProvider>
    );
    mockParams = { ...mockParams, d: '2027-01-23' };
    await view.rerender(
      <ToastProvider>
        <CalendarScreen />
      </ToastProvider>
    );
    expect(screen.getAllByText('January 2027').length).toBeGreaterThan(0);
  });

  it('moves between months and stops at the end of next year', async () => {
    await show({ d: '2027-12-01' });
    expect(screen.getByLabelText('Next month').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.getByText('November 2027')).toBeTruthy();
    expect(screen.queryByText(/are not published yet/)).toBeNull();
  });

  it('says when a year has no holiday list yet', async () => {
    await show({ now: '2027-11-29', d: '2028-11-01' });
    expect(screen.getByText('November 2028')).toBeTruthy();
    expect(screen.getByText('Government holidays for 2028 are not published yet.')).toBeTruthy();
  });

  it('shows both government holidays of 20 May 2027', async () => {
    await show({ now: '2027-01-01', d: '2027-05-20' });
    expect(screen.getByLabelText(/20 May 2027.*Eid al-Adha holiday, Buddha Purnima$/)).toBeTruthy();
  });

  it('shows Shab-e-Meraj as an optional holiday, never as a government holiday', async () => {
    await show({ now: '2027-01-03', d: '2027-01-06' });
    const cell = screen.getByLabelText(/ 6 January 2027.*Shab-e-Meraj \(optional holiday\)$/);
    const red = screen.getByLabelText(/ 24 January 2027.*Shab-e-Barat$/);
    const number = (day: typeof cell, n: string) =>
      within(day).getAllByText(n)[0]!.props.className as string;
    expect(number(red, '24')).toContain('text-danger');
    expect(number(cell, '6')).not.toContain('text-danger');
    // The day's card: what kind of day, whose night, and that it is not a day off for everyone.
    const card = screen.getByLabelText(
      /^Shab-e-Meraj, Optional holiday · depends on the moon, By Bangladesh's dates.*Tuesday,? 5 Jan\. The holiday is the day after\., Not a day off for everyone/
    );
    expect(card.props.accessibilityLabel).not.toContain('Government');
    expect(screen.getByLabelText(/^Shab-e-Meraj, Optional holiday, 6 Jan/)).toBeTruthy();
  });

  it('names the optional kind under the month only when that month has one', async () => {
    await show({ now: '2027-01-03', d: '2027-01-06' });
    expect(screen.getByText('Optional holiday')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByText('February 2027')).toBeTruthy();
    expect(screen.queryByText('Optional holiday')).toBeNull();
    expect(screen.getByText('Government holiday')).toBeTruthy();
  });

  it('says it in Bangla too', async () => {
    await act(async () => setLang('bn'));
    await show({ now: '2027-01-03', d: '2027-01-06' });
    expect(
      screen.getByLabelText(/^শবে মেরাজ, ঐচ্ছিক ছুটি · চাঁদ দেখার ওপর নির্ভর করে, .*এটি সবার ছুটি নয়/)
    ).toBeTruthy();
  });

  it('selects a day and says when its Hijri date began', async () => {
    await show({});
    await fireEvent.press(screen.getByLabelText(/^Monday.* 23 November 2026/));
    expect(
      screen.getByText(/13 Jumādā al-Ākhirah began at Maghrib on the evening of Sunday.*22 Nov/)
    ).toBeTruthy();
    expect(screen.getByLabelText(/^Ayyām al-Bīḍ, Monthly Sunnah/)).toBeTruthy();
  });

  it('switches to the Hijri month and remembers it under the web key', async () => {
    await show({});
    await fireEvent.press(screen.getByRole('radio', { name: 'Hijri' }));
    expect(screen.getByText('Jumādā al-Ākhirah 1448 AH')).toBeTruthy();
    expect(prefStore.getString('bustandeen_calendar_grid')).toBe('hijri');
  });

  it('lists the next months by heading, and a row goes to its day', async () => {
    await show({});
    expect(screen.getByText('Next 3 months')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Laylat al-Barā'ah, Islamic day, 23 Jan/));
    expect(screen.getAllByText('January 2027').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByText('November 2026')).toBeTruthy();
  });

  it('shows no holidays, Bengali dates or their legend without a country', async () => {
    await show({ country: 'none', d: '2026-12-16' });
    expect(screen.queryByText(/বঙ্গাব্দ/)).toBeNull();
    expect(screen.queryByText('Government holiday')).toBeNull();
  });

  it('goes back, or to the tab when opened from a link', async () => {
    await show({});
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockBack).toHaveBeenCalled();
    mockCanGoBack = false;
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockReplace).toHaveBeenCalledWith('/events');
  });

  it('opens its settings, and a change applies at once and is saved', async () => {
    await show({});
    await fireEvent.press(screen.getByLabelText('Calendar settings'));
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/calendar-settings' })
    );
    // The page behind it stays mounted, as in the app.
    await render(
      <ToastProvider>
        <CalendarScreen />
        <CalendarSettingsScreen />
      </ToastProvider>
    );
    await fireEvent.press(screen.getByTestId('calendar-layers'));
    await fireEvent.press(screen.getByRole('checkbox', { name: /^Bengali/ }));
    expect(screen.queryByText(/বঙ্গাব্দ$/)).toBeNull();
    expect(prefStore.getString('bustandeen_calendar_layers')).toBe('greg,hijri');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'English (Gregorian)' }));
    // Hijri alone: it cannot be turned off, and there is no grid to choose.
    expect(
      screen.getByRole('checkbox', { name: /^Hijri, At least one/ }).props.accessibilityState
    ).toMatchObject({ checked: true, disabled: true });
    expect(screen.queryByRole('radio', { name: 'Hijri' })).toBeNull();
    expect(screen.getAllByText('Jumādā al-Ākhirah 1448 AH').length).toBeGreaterThan(0);
  });

  it('hides the kinds that are off, in the grid, the legend and the lists', async () => {
    await show({ d: '2026-12-16' });
    await act(async () =>
      calendarStore.update({ show: { islamic: false, holiday: false, national: false } })
    );
    expect(screen.queryByText('Government holiday')).toBeNull();
    expect(screen.queryByText('This month')).toBeNull();
    expect(screen.getByLabelText(/16 December 2026/).props.accessibilityLabel).not.toMatch(
      /Victory/
    );
  });

  it('follows the week settings', async () => {
    await show({});
    await act(async () => calendarStore.update({ weekend: [] }));
    expect(screen.queryByText('Weekend')).toBeNull();
    expect(prefStore.getString('bustandeen_calendar_weekend')).toBe('');
  });

  it('the grid, the day and the special days move at once with the Hijri setting', async () => {
    await show({ d: '2026-11-23' });
    expect(
      screen.getByLabelText(/23 November 2026, 13 Jumādā al-Ākhirah.*Ayyām al-Bīḍ/)
    ).toBeTruthy();
    expect(screen.getByText(/began at Maghrib.*No announcement entered/)).toBeTruthy();
    await act(async () => chooseHijri(-1));
    const moved = screen.getByLabelText(/23 November 2026, 12 Jumādā al-Ākhirah/);
    expect(moved.props.accessibilityLabel).not.toMatch(/Ayyām al-Bīḍ/);
    expect(
      screen.getByText(/began at Maghrib.*Umm al-Qura with your own adjustment\.$/)
    ).toBeTruthy();
    await act(async () => chooseHijri(null));
  });
});
