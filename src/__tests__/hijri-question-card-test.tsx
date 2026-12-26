import { loadZoneLookup } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { MonthQuestionCard } from '@/features/hijri/components/MonthQuestionCard';
import {
  applyHijriChoice,
  hijriOfDay,
  readHijriChoice,
  readStoredInputs,
} from '@/features/hijri/logic/inputs';
import { chooseEveryMonth, chooseHijri, resetHijriSyncForTests } from '@/features/hijri/store';
import { clearPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { ToastProvider } from '@/ui/Overlays';

// Home's questions in a country nobody enters announcements for: London, Ramadan 1448 (Umm al-Qura 2027-02-08).

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/features/auth/store', () => ({
  useAuth: () => ({ status: 'signed_out' }),
  authStore: () => ({ get: () => ({ status: 'signed_out' }), subscribe: () => () => true }),
}));
const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({ api: { request: (...a: unknown[]) => mockRequest(...a) } }));

const LONDON = { latitude: 51.5074, longitude: -0.1278, name: 'London, United Kingdom' };
const announce = (...r: [month: number, start: string][]) =>
  prefStore.setString(
    PREF_KEYS.moonSighting,
    JSON.stringify(
      r.map(([hijriMonth, startDate]) => ({
        country: 'GB',
        hijriYear: 1448,
        hijriMonth,
        startDate,
      }))
    )
  );
/** London's clock in winter is UTC. */
const at = (day: string, h: number) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00Z`);
const show = (day: string, h = 12) =>
  render(
    <ToastProvider>
      <MonthQuestionCard now={at(day, h)} />
    </ToastProvider>
  );
const card = () => screen.queryByTestId('home-hijri-question');
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const on = (day: string) => {
  const h = hijriOfDay(day, prefStore);
  return `${h.day}/${h.month}`;
};

beforeEach(async () => {
  await act(async () => setLang('en'));
  savePlace(LONDON);
  await loadZoneLookup();
  prefStore.setString(PREF_KEYS.hijriCountry, 'GB');
  announce();
});
afterEach(() => {
  jest.useRealTimers();
  clearPlace();
  resetHijriSyncForTests();
  for (const k of [
    PREF_KEYS.hijriCountry,
    PREF_KEYS.moonSighting,
    PREF_KEYS.hijriOffset,
    PREF_KEYS.hijriManual,
    PREF_KEYS.hijriAnswers,
    PREF_KEYS.hijriAskClosed,
    PREF_KEYS.hijriEveryMonth,
  ])
    prefStore.remove(k);
});

it('asks from Maghrib on the 29th; the answer moves the dates and is sent nowhere', async () => {
  await show('2027-02-06', 12);
  expect(card()).toBeNull();
  await screen.unmount();
  await show('2027-02-07', 18);
  expect(card()).toHaveTextContent(/When is the first fast of Ramadan where you are\?/);
  expect(on('2027-02-08')).toBe('1/9');
  await press('Tuesday 9 February');
  expect(card()).toBeNull();
  expect(
    screen.getByText('Saved. Ramadan starts on Tuesday 9 February in your app.')
  ).toBeOnTheScreen();
  expect(on('2027-02-08')).toBe('30/8');
  expect(on('2027-02-09')).toBe('1/9');
  expect(mockRequest).not.toHaveBeenCalled();
});

it('an ordinary month is asked about only when chosen, by its own name', async () => {
  await show('2027-01-08', 18);
  expect(card()).toBeNull();
  await act(async () => chooseEveryMonth(true));
  expect(card()).toHaveTextContent(/When does Sha'bān begin where you are\?/);
  await press('Sunday 10 January');
  expect(
    screen.getByText("Saved. Sha'bān begins on Sunday 10 January in your app.")
  ).toBeOnTheScreen();
  expect(on('2027-01-09')).toBe('30/7');
  expect(on('2027-01-10')).toBe('1/8');
  await screen.unmount();
  announce([8, '2027-01-09']);
  await show('2027-01-12');
  expect(screen.getByTestId('home-hijri-difference')).toHaveTextContent(/Two dates for Sha'bān/);
});

it('Another date shows the rest, and Back returns', async () => {
  await show('2027-02-07', 18);
  await press('Another date');
  expect(screen.queryByText('Monday 8 February')).toBeNull();
  expect(screen.getByText('Wednesday 10 February')).toBeOnTheScreen();
  await press('Back');
  expect(screen.getByText('Monday 8 February')).toBeOnTheScreen();
});

it('the cross is for that month only; Not known yet only until the app is opened again', async () => {
  await show('2027-02-07', 18);
  await press('Not known yet');
  expect(card()).toBeNull();
  await act(async () => resetHijriSyncForTests());
  await screen.unmount();
  await show('2027-02-08');
  await press('Close, and do not ask again this month');
  expect(card()).toBeNull();
  await screen.unmount();
  await show('2027-02-09');
  expect(card()).toBeNull();
  await screen.unmount();
  await show('2027-03-09');
  expect(card()).toHaveTextContent(/When is Eid al-Fitr where you are\?/);
});

it('is Eid tomorrow, then today: both answers set the 30th', async () => {
  prefStore.setString(
    PREF_KEYS.hijriAnswers,
    JSON.stringify([{ country: 'GB', year: 1448, month: 9, start: '2027-02-09' }])
  );
  await show('2027-03-09', 19);
  expect(card()).toHaveTextContent(/Is Eid tomorrow where you are\?/);
  expect(screen.queryByText('Another date')).toBeNull();
  await press('No, tomorrow is the 30th fast');
  expect(on('2027-03-10')).toBe('30/9');
  expect(on('2027-03-11')).toBe('1/10');
});

it('does not ask before the announcements were read once', async () => {
  prefStore.remove(PREF_KEYS.moonSighting);
  await show('2027-02-08');
  expect(card()).toBeNull();
});

it('an announcement that differs: the person chooses, and an old own number does not come back', async () => {
  applyHijriChoice(prefStore, -1);
  prefStore.setString(
    PREF_KEYS.hijriAnswers,
    JSON.stringify([{ country: 'GB', year: 1448, month: 9, start: '2027-02-09' }])
  );
  announce([9, '2027-02-08']);
  await show('2027-02-09');
  expect(screen.getByTestId('home-hijri-difference')).toHaveTextContent(
    /Announced for United Kingdom: Monday 8 February\s*Your answer: Tuesday 9 February/
  );
  await press('Use the announcement');
  expect(screen.queryByTestId('home-hijri-difference')).toBeNull();
  expect(on('2027-02-09')).toBe('2/9');
  expect(readHijriChoice(prefStore)).toBeNull();
});

it('says which other answer goes when the announcement is used', async () => {
  prefStore.setString(
    PREF_KEYS.hijriAnswers,
    JSON.stringify([
      { country: 'GB', year: 1448, month: 9, start: '2027-02-09' },
      { country: 'GB', year: 1448, month: 10, start: '2027-03-10' },
    ])
  );
  announce([10, '2027-03-09']);
  await show('2027-03-09');
  expect(screen.getByTestId('home-hijri-difference')).toHaveTextContent(
    /Two dates for Eid al-Fitr.*also removes your answer for Ramadan\./s
  );
  await press('Use the announcement');
  expect(on('2027-03-09')).toBe('1/10');
  expect(prefStore.getString(PREF_KEYS.hijriAnswers) ?? '[]').toBe('[]');
});

it('Keep my answer keeps it, and is not asked again', async () => {
  prefStore.setString(
    PREF_KEYS.hijriAnswers,
    JSON.stringify([{ country: 'GB', year: 1448, month: 9, start: '2027-02-09' }])
  );
  announce([9, '2027-02-08']);
  await show('2027-02-09');
  await press('Keep my answer');
  expect(screen.queryByTestId('home-hijri-difference')).toBeNull();
  expect(on('2027-02-09')).toBe('1/9');
});

it('reads in Bangla', async () => {
  await act(async () => setLang('bn'));
  await show('2027-02-07', 18);
  expect(card()).toHaveTextContent(/আপনার এলাকায় রমজানের প্রথম রোজা কবে\?/);
  expect(screen.getByTestId('home-hijri-answer-2027-02-08')).toHaveTextContent(/সোমবার/);
});

describe('"Your answer" in the date setting', () => {
  const settings = async (day: string, h = 12) => {
    jest.useFakeTimers({ now: at(day, h), doNotFake: ['nextTick', 'setImmediate'] });
    await render(<HijriDateSetting />);
  };
  it('takes an answer, changes it, and removing it brings the earlier number back', async () => {
    applyHijriChoice(prefStore, -1);
    await settings('2027-02-10');
    await fireEvent.press(screen.getByTestId('hijri-answers'));
    await fireEvent.press(screen.getByTestId('hijri-answer-9'));
    await fireEvent.press(screen.getByTestId('hijri-answer-2027-02-08'));
    expect(on('2027-02-10')).toBe('3/9');
    // The number stays stored, but is not the one in force.
    expect(readStoredInputs(prefStore)).toMatchObject({ manual: true, userOffset: -1 });
    expect(screen.getByTestId('hijri-offset--1')).not.toBeChecked();
    expect(screen.getByText('Kept on this phone, for United Kingdom.')).toBeOnTheScreen();
    await press('Remove my answers');
    expect(on('2027-02-10')).toBe('2/9');
    expect(screen.getByTestId('hijri-offset--1')).toBeChecked();
  });
  it('choosing Automatic or a number removes the answers', async () => {
    prefStore.setString(
      PREF_KEYS.hijriAnswers,
      JSON.stringify([{ country: 'GB', year: 1448, month: 9, start: '2027-02-09' }])
    );
    await settings('2027-02-10');
    await act(async () => chooseHijri(1));
    expect(prefStore.getString(PREF_KEYS.hijriAnswers)).toBeUndefined();
    expect(on('2027-02-10')).toBe('4/9');
  });
  it('says when it can be used, and is not there for Bangladesh', async () => {
    await settings('2027-01-10');
    expect(screen.getByTestId('hijri-answers')).toHaveTextContent(/Near Ramadan and each Eid/);
    await screen.unmount();
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    await render(<HijriDateSetting />);
    expect(screen.queryByTestId('hijri-answers')).toBeNull();
  });
});
