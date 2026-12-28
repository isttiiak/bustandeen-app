import { calendarDays } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SPECIAL_DAY_NAMES, type SpecialDayId } from '@/features/events/content/data';
import { addDays, isSpecialOn, nextDayOf } from '@/features/events/data/source';
import { SpecialDayScreen } from '@/features/events/screens/SpecialDayScreen';
import { calendarStore } from '@/features/events/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockParams: Record<string, string> = {};
let mockCanGoBack = true;
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    push: mockPush,
    canGoBack: () => mockCanGoBack,
  }),
}));

const show = async (params: Record<string, string>) => {
  mockParams = { now: '2026-12-01', country: 'BD', ...params };
  await render(<SpecialDayScreen />);
};
const dayOf = calendarDays({ manual: false, userOffset: 0, country: null, records: [] });
const IDS = Object.keys(SPECIAL_DAY_NAMES) as SpecialDayId[];

beforeEach(async () => {
  mockCanGoBack = true;
  jest.clearAllMocks();
  prefStore.remove(PREF_KEYS.moonSighting);
  prefStore.remove(PREF_KEYS.hijriCountry);
  await act(async () => setLang('en'));
});

describe('special-day page', () => {
  it.each(IDS)('%s: its names and a date, and no religious text or citation', async (id) => {
    await show({ id });
    const { name, arabic, badge } = SPECIAL_DAY_NAMES[id];
    // Eid al-Fitr is not announced here.
    const title = id === 'eid_fitr' ? `${name.en} (expected)` : name.en;
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(arabic)).toBeTruthy();
    expect(screen.getByLabelText(`${title}, ${badge.en}`)).toBeTruthy();
    expect(isSpecialOn(nextDayOf(dayOf, id, '2026-12-01')!, id)).toBe(true);
    expect(
      screen.queryByText(/expiat|forgiv|Bukh|Muslim \d|Ṣaḥīḥ|Significance|What to do/)
    ).toBeNull();
  });

  it('a day of fasting opens the Fasting page, and no other day does', async () => {
    const offeredNow = async () => {
      const offered: string[] = [];
      for (const id of IDS) {
        await show({ id });
        if (screen.queryByTestId('track-fast')) offered.push(id);
        await screen.unmount();
      }
      return offered.sort();
    };
    // Arafah's date may be Eid until Dhul Ḥijjah is known.
    expect(await offeredNow()).not.toContain('arafah');
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(
      PREF_KEYS.moonSighting,
      JSON.stringify([{ country: 'GB', hijriYear: 1448, hijriMonth: 12, startDate: '2027-05-07' }])
    );
    expect(await offeredNow()).toEqual(
      ['arafah', 'ashura', 'ayyam_al_bid', 'dhul_hijjah_first10', 'fast_mon_thu'].sort()
    );
    await show({ id: 'arafah' });
    await fireEvent.press(screen.getByRole('button', { name: 'Track this fast' }));
    expect(mockPush).toHaveBeenCalledWith('/fasting');
  });

  it('a Thursday that may be Eid is passed over, and offers no fast when opened for it', async () => {
    // No moon records: 11 March 2027 may still be Eid in the country.
    await show({ id: 'fast_mon_thu', now: '2027-03-09' });
    expect(screen.getByText(/15 March 2027$/)).toBeTruthy();
    expect(screen.getByTestId('track-fast')).toBeTruthy();
    await screen.unmount();
    await show({ id: 'fast_mon_thu', now: '2027-03-09', d: '2027-03-11' });
    expect(screen.queryByTestId('track-fast')).toBeNull();
  });

  it('shows the day it was opened for', async () => {
    await show({ id: 'ayyam_al_bid', d: '2026-11-24' });
    expect(screen.getByText(/24 November 2026$/)).toBeTruthy();
    expect(screen.getByText('14 Jumādā al-Ākhirah 1448 AH')).toBeTruthy();
    expect(screen.queryByText(/^in |tomorrow/)).toBeNull(); // past: no countdown
  });

  it('shows the next time it falls for a wrong or missing day', async () => {
    await show({ id: 'eid_fitr', d: '2026-12-16' });
    expect(screen.getByText(/9 March 2027$/)).toBeTruthy();
    expect(screen.getByText('in 98 days')).toBeTruthy();
    expect(screen.getByText('Eid al-Fiṭr (expected)')).toBeTruthy();
    expect(screen.getByText('30 Ramaḍān or 1 Shawwāl 1448 AH')).toBeTruthy();
  });

  it("says when a night begins: mid-Sha'ban on the 15th only", async () => {
    expect(isSpecialOn(dayOf('2027-01-22'), 'shab_e_barat')).toBe(false);
    await show({ id: 'shab_e_barat' });
    expect(screen.getByText(/23 January 2027$/)).toBeTruthy();
    expect(screen.getByText(/The night begins at Maghrib on Friday.* 22 Jan/)).toBeTruthy();
  });

  it.each([
    ['2027-01-21', true],
    ['2027-01-22', false], // the night begins this evening
    ['2027-01-23', false], // it was last night
  ])('a night is never called "Today" or "tomorrow" (%s)', async (now, countdown) => {
    await show({ id: 'shab_e_barat', d: '2027-01-23', now });
    expect(screen.queryByText(/^(Today|tomorrow)$/i)).toBeNull();
    expect(!!screen.queryByText('in 2 days')).toBe(countdown);
    expect(screen.getByText(/The night begins at Maghrib on Friday.* 22 Jan/)).toBeTruthy();
  });

  it("'Āshūrā is the 10th, also when the 9th comes first, and a day to come has not begun", async () => {
    await show({ id: 'ashura' });
    expect(screen.getByText(/^10 Muharram 1449 AH$/)).toBeTruthy();
    expect(screen.getByText(/10 Muharram begins at Maghrib on the evening of/)).toBeTruthy();
    expect(screen.queryByText(/began/)).toBeNull();
    await screen.unmount();
    // The 9th, opened from the calendar, stays the 9th.
    const tenth = nextDayOf(dayOf, 'ashura', '2026-12-01', (d) => dayOf(d).hijri.day === 9)!.ymd;
    await show({ id: 'ashura', d: addDays(tenth, -1), now: tenth });
    expect(screen.getByText(/9 Muharram began at Maghrib/)).toBeTruthy();
  });

  it('follows the calendars that are on', async () => {
    await act(async () => calendarStore.update({ layers: ['greg'] }));
    await show({ id: 'arafah' });
    expect(screen.queryByText(/1448 AH$|বঙ্গাব্দ|(began|begins) at Maghrib/)).toBeNull();
    await act(async () => calendarStore.update({ layers: ['greg', 'hijri', 'bn'] }));
  });

  it('shows Bangla', async () => {
    await act(async () => setLang('bn'));
    await show({ id: 'ashura' });
    expect(screen.getByText('আশূরা')).toBeTruthy();
    expect(screen.getByText('কবে')).toBeTruthy();
  });

  it.each(['nope', 'toString'])('says so for an unknown day (%s)', async (id) => {
    await show({ id });
    expect(screen.getByText('Special day not found.')).toBeTruthy();
  });

  it('goes back, or to the tab when opened from a link', async () => {
    await show({ id: 'friday' });
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockBack).toHaveBeenCalled();
    mockCanGoBack = false;
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockReplace).toHaveBeenCalledWith('/events');
  });
});
