import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { EventsScreen } from '@/features/events/screens/EventsScreen';
import { calendarStore } from '@/features/events/store';
import { chooseHijri, refreshMoonSighting, resetHijriSyncForTests } from '@/features/hijri/store';
import { setLang } from '@/features/settings/langStore';
import { bumpPrayerSettings } from '@/features/prayer-times/settingsStore';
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
const { api } = jest.requireMock('@/lib/api') as { api: { request: jest.Mock } };
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, canGoBack: () => true, back: mockBack }),
}));
const mockBack = jest.fn();

const show = async (params: Record<string, string>) => {
  mockParams = params;
  await render(
    <ToastProvider>
      <EventsScreen />
    </ToastProvider>
  );
};

beforeEach(() => act(async () => setLang('en')));

describe("Today's tab", () => {
  it('reads the arch as one element with every date and where the Hijri one comes from', async () => {
    await show({ now: '2026-11-29', country: 'BD' });
    expect(
      screen.getByLabelText(
        /^19 Jumādā al-Ākhirah 1448 AH, .*2026, ১৪ অগ্রহায়ণ ১৪৩৩ বঙ্গাব্দ, Umm al-Qura calendar$/
      )
    ).toBeTruthy();
    expect(screen.getByText('No special day today')).toBeTruthy();
  });

  it('lists several events, and only Islamic days are buttons', async () => {
    await show({ now: '2026-03-20', country: 'BD' });
    const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(buttons).toEqual(
      expect.arrayContaining([expect.stringMatching(/^Eid al-Fiṭr \(expected\), /)])
    );
    expect(buttons.some((l: string) => l.startsWith('Jumatul Bidaa'))).toBe(false);
    expect(screen.getByLabelText(/^Jumatul Bidaa, Government holiday/)).toBeTruthy();
  });

  it('hides Bengali and holidays with no country', async () => {
    await show({ now: '2026-12-16', country: 'none' });
    expect(screen.queryByText(/বঙ্গাব্দ/)).toBeNull();
    expect(screen.queryByText('Victory Day')).toBeNull();
    expect(screen.getByText(/at midnight here/)).toBeTruthy();
  });

  it('shows Bangla with Bangla digits', async () => {
    await act(async () => setLang('bn'));
    await show({ now: '2026-11-29', country: 'BD' });
    expect(screen.getByLabelText(/^১৯ জুমাদাল আখিরাহ ১৪৪৮ হিজরি/)).toBeTruthy();
  });

  it('shows no religious prose and no citation', async () => {
    await show({ now: '2026-05-26', country: 'GB' });
    expect(screen.getByText('Day of Arafah')).toBeTruthy();
    expect(screen.queryByText(/expiates|Ṣaḥīḥ|Muslim \d/)).toBeNull();
  });

  it('without a place, says the date changes at midnight and opens the place page', async () => {
    await show({ now: '2026-11-29', country: 'BD' });
    await fireEvent.press(screen.getByLabelText('Choose location'));
    expect(mockPush).toHaveBeenLastCalledWith('/place');
  });

  it('opens the calendar, on the day of a coming row', async () => {
    await show({ now: '2026-11-29', country: 'BD' });
    await fireEvent.press(screen.getAllByLabelText('Open calendar')[0]!);
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/calendar',
      params: { now: '2026-11-29', country: 'BD' },
    });
    await fireEvent.press(screen.getByLabelText(/^Victory Day, /));
    expect(mockPush.mock.lastCall[0].params.d).toBe('2026-12-16');
  });

  it('without Hijri, the arch says the English date and nothing about the moon', async () => {
    await act(async () => calendarStore.update({ layers: ['greg'] }));
    await show({ now: '2026-11-29', country: 'BD' });
    expect(screen.getByLabelText('29 November 2026, Sunday')).toBeTruthy();
    expect(screen.queryByText(/Date changes/)).toBeNull();
    await act(async () => calendarStore.update({ layers: ['greg', 'hijri', 'bn'] }));
  });
});

describe('real dates', () => {
  const DHAKA = JSON.stringify({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka' });
  const RECORD = JSON.stringify([
    {
      id: 'BD-1448-5',
      country: 'BD',
      hijriYear: 1448,
      hijriMonth: 5,
      startDate: '2026-10-13',
      effectiveFrom: '2026-10-13',
      offset: -1,
      note: 'fixture',
    },
  ]);
  const KEYS = [PREF_KEYS.location, PREF_KEYS.hijriCountry, PREF_KEYS.moonSighting] as const;
  beforeEach(async () => {
    await act(async () => calendarStore.update({ layers: ['greg', 'hijri', 'bn'] }));
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
  });
  afterEach(async () => {
    KEYS.forEach((k) => prefStore.remove(k));
    await act(async () => chooseHijri(null));
    jest.useRealTimers();
  });

  it("follows the country's announcement, and says so", async () => {
    prefStore.setString(PREF_KEYS.moonSighting, RECORD);
    await show({ now: '2026-10-20' });
    expect(
      screen.getByLabelText(/^8 Jumādā al-Ūlā 1448 AH, .*Announced in Bangladesh$/)
    ).toBeTruthy();
  });

  describe('the end of Ramadan', () => {
    const start = (hijriMonth: number, startDate: string) => ({
      country: 'BD',
      hijriYear: 1448,
      hijriMonth,
      startDate,
    });
    const records = (...r: object[]) =>
      prefStore.setString(PREF_KEYS.moonSighting, JSON.stringify(r));

    it('Eid is only expected until it is announced, before and on the day', async () => {
      records(start(9, '2027-02-09'));
      await show({ now: '2027-03-09' });
      expect(
        screen.getByLabelText(/^Eid al-Fiṭr \(expected\), .*10 Mar · 30 Ramaḍān or 1 Shawwāl/)
      ).toBeTruthy();
      // The government's Eid holiday is listed on the same day.
      expect(
        screen.getByLabelText(
          /^Eid al-Fitr, Government holiday, .*10 Mar · 30 Ramaḍān or 1 Shawwāl/
        )
      ).toBeTruthy();
      expect(screen.getAllByText('10 Mar · 30 Ramaḍān or 1 Shawwāl')).toHaveLength(2);
      expect(screen.getByText('Date changes: 30 Ramaḍān or 1 Shawwāl')).toBeTruthy();
      await screen.unmount();
      await show({ now: '2027-03-10' });
      expect(screen.getByLabelText(/^Eid al-Fiṭr \(expected\), /)).toBeTruthy();
      expect(screen.queryByText('Eid al-Fiṭr')).toBeNull();
      // The large date at the top names both days too, on the screen and to a screen reader.
      expect(screen.getByText('30 / 1')).toBeTruthy();
      expect(screen.getAllByText('Ramaḍān or Shawwāl 1448 AH').length).toBeGreaterThan(0);
      expect(screen.getByLabelText(/^30 Ramaḍān or 1 Shawwāl 1448 AH, /)).toBeTruthy();
      expect(screen.queryByText(/^1 Shawwāl|^Shawwāl 1448/)).toBeNull();
    });
    it('the day after says it may be Eid, and names no Thursday fast', async () => {
      records(start(9, '2027-02-09'));
      await show({ now: '2027-03-11' });
      expect(screen.getByTestId('events-maybe-eid')).toBeTruthy();
      expect(screen.getByLabelText(/^1 or 2 Shawwāl 1448 AH, /)).toBeTruthy();
      expect(screen.queryByLabelText(/fast/i)).toBeNull();
    });
    it.each([
      ['no moon records', [], null],
      ['an own adjustment, Eid announced', [start(9, '2027-02-09'), start(10, '2027-03-11')], 1],
    ])('%s: no Thursday fast on 11 March', async (_name, all, own) => {
      records(...all);
      await act(async () => chooseHijri(own));
      await show({ now: '2027-03-11' });
      expect(screen.queryByLabelText(/fast/i)).toBeNull();
      await screen.unmount();
      await show({ now: '2027-03-18' });
      expect(screen.getAllByLabelText(/fast/i).length).toBeGreaterThan(0);
    });
    it('announced: plain Eid', async () => {
      records(start(9, '2027-02-09'), start(10, '2027-03-10'));
      await show({ now: '2027-03-10' });
      expect(screen.getByText('Eid al-Fiṭr')).toBeTruthy();
      expect(screen.queryByText(/expected\)|30 Ramaḍān/)).toBeNull();
    });
  });

  it('moves at once when the person changes their own adjustment', async () => {
    await show({ now: '2026-11-29' });
    expect(screen.getByLabelText(/^19 Jumādā al-Ākhirah .*Umm al-Qura calendar$/)).toBeTruthy();
    await act(async () => chooseHijri(-2));
    expect(screen.getByLabelText(/^17 Jumādā al-Ākhirah .*Your adjustment$/)).toBeTruthy();
  });

  it('with a place: before Maghrib it says when the date changes, after it the date has changed', async () => {
    prefStore.setString(PREF_KEYS.location, DHAKA);
    prefStore.setString(PREF_KEYS.moonSighting, RECORD);
    // Maghrib in Dhaka on 13 December 2026 is about 17:12.
    jest.useFakeTimers({ now: new Date('2026-12-13T16:00:00+06:00') });
    await show({});
    expect(screen.getByLabelText(/^3 Rajab 1448 AH, Sunday/)).toBeTruthy();
    expect(screen.getByText('Date changes: 4 Rajab')).toBeTruthy();
    expect(screen.getByText(/^from Maghrib 05:1\d PM$/)).toBeTruthy();
    expect(screen.queryByLabelText('Choose location')).toBeNull();
    await act(async () => {
      jest.setSystemTime(new Date('2026-12-13T18:00:00+06:00'));
      jest.advanceTimersByTime(60_000);
    });
    // The Salat tab still says 3 Rajab until Fajr: that is the prayer date (rule 5).
    expect(screen.getByLabelText(/^4 Rajab 1448 AH, Sunday.*13 December 2026/)).toBeTruthy();
    expect(screen.getByText('Date changed: 4 Rajab')).toBeTruthy();
    expect(screen.getByText(/^at Maghrib 05:1\d PM$/)).toBeTruthy();
  });

  it('moves at once when a new announcement arrives while the tab is open', async () => {
    await show({ now: '2026-10-20' });
    expect(screen.getByLabelText(/^9 Jumādā al-Ūlā 1448 AH, .*Umm al-Qura calendar$/)).toBeTruthy();
    api.request.mockResolvedValueOnce({ records: JSON.parse(RECORD) });
    await act(async () => {
      resetHijriSyncForTests();
      await refreshMoonSighting();
    });
    expect(
      screen.getByLabelText(/^8 Jumādā al-Ūlā 1448 AH, .*Announced in Bangladesh$/)
    ).toBeTruthy();
  });

  it('the Maghrib time follows the prayer time settings while the tab is open', async () => {
    prefStore.setString(PREF_KEYS.location, DHAKA);
    jest.useFakeTimers({ now: new Date('2026-12-13T16:00:00+06:00') });
    await show({});
    const before = screen.getByText(/^from Maghrib/).props.children;
    // Tehran's Maghrib is later than sunset; the usual methods' is sunset.
    prefStore.setString('bustandeen_calc_method', 'Tehran');
    await act(async () => bumpPrayerSettings());
    expect(screen.getByText(/^from Maghrib/).props.children).not.toEqual(before);
    prefStore.remove('bustandeen_calc_method');
    await act(async () => bumpPrayerSettings());
  });

  it("shows the place's country: no Bangladesh holidays elsewhere", async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    await show({ now: '2026-12-16' });
    expect(screen.queryByText('Victory Day')).toBeNull();
  });

  it('names both days of a Ramadan the person has not dated yet, only where the app asks', async () => {
    prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
    prefStore.setString(PREF_KEYS.moonSighting, '[]');
    await show({ now: '2027-02-08' });
    expect(screen.getByLabelText(/30 Sha'bān or 1 Ramaḍān 1448 AH/)).toBeTruthy();
    await screen.unmount();
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    await show({ now: '2027-02-08' });
    expect(screen.queryByLabelText(/30 Sha'bān or 1 Ramaḍān/)).toBeNull();
  });

  it('an impossible date in a link is ignored', async () => {
    await show({ now: '2026-02-31' });
    expect(screen.getByTestId('month-arch')).toBeTruthy();
  });
});
