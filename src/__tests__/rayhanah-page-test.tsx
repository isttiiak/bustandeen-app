import { fireEvent, render, screen } from '@testing-library/react-native';

import { spanText } from '@/features/rayhanah/components/RayhanahCards';
import { RayhanahPage, type RayhanahPageProps } from '@/features/rayhanah/components/RayhanahPage';
import { SchoolQuestion } from '@/features/rayhanah/components/School';
import { STATES, type PreviewState } from '@/features/rayhanah/dev/fixtures';
import { lastDayEffect } from '@/features/rayhanah/logic/lastDayEffect';
import { setLang } from '@/features/settings/langStore';

// P8-04: her page in each state of the approved pictures.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const show = async (state: PreviewState, over: Partial<RayhanahPageProps> = {}) => {
  const on = {
    onBack: jest.fn(),
    onSettings: jest.fn(),
    onAgain: jest.fn(),
    onSchool: jest.fn(),
    onStart: jest.fn(),
    onEnd: jest.fn(),
    onStillGoing: jest.fn(),
    onLastDay: jest.fn(),
    onReopen: jest.fn(),
    onEdit: jest.fn(),
    onPast: jest.fn(),
    onFasting: jest.fn(),
    onEditActive: jest.fn(),
    onFertile: jest.fn(),
  };
  await render(
    <RayhanahPage
      record={state.record}
      today={state.today}
      name="Amina"
      offline={!!state.offline}
      waiting={!!state.record.active?.waiting}
      busy={false}
      fasts={state.fasts}
      plan={state.plan ?? null}
      ramadanIn={null}
      fertile={!!state.fertile}
      {...on}
      {...over}
    />
  );
  return on;
};

afterEach(() => setLang('en'));

describe('what her days mean', () => {
  it.each([
    ['on an excused day', STATES['on-days'], 'You are excused today'],
    ['on another day', STATES['off-days'], 'On your Rayhanah days'],
  ] as const)('%s', async (_name, state, title) => {
    await show(state);
    expect(screen.getByTestId('rayhanah-days')).toBeTruthy();
    expect(screen.getByText(title)).toBeTruthy();
    for (const line of [
      /^Allah has lifted prayer/,
      /join your list of fasts to make up/,
      /^Your statistics leave these days out/,
      /listening keeps your Quran connection/,
      /^Reminders come on your Rayhanah days too/,
    ])
      expect(screen.getByText(line)).toBeTruthy();
  });
});

describe('her page', () => {
  it('not on her days: she can start, reopen for three days, and correct an earlier period', async () => {
    const on = await show(STATES['off-days']);
    expect(screen.getByText('Assalamu alaikum, Amina')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rayhanah-start'));
    await fireEvent.press(screen.getByTestId('rayhanah-reopen'));
    await fireEvent.press(screen.getByTestId('rayhanah-edit-2027-01-17'));
    expect(on.onStart).toHaveBeenCalled();
    expect(on.onReopen.mock.calls[0][0]).toMatchObject({ startDate: '2027-02-15' });
    expect(on.onEdit.mock.calls[0][0]).toMatchObject({ startDate: '2027-01-17' });
    expect(screen.getByText('7 left')).toBeTruthy();
  });

  it('on her days: the day, the end, and no start', async () => {
    const on = await show(STATES['on-days']);
    expect(screen.getByText('Day 4')).toBeTruthy();
    expect(screen.queryByTestId('rayhanah-start')).toBeNull();
    await fireEvent.press(screen.getByTestId('rayhanah-end'));
    expect(on.onEnd).toHaveBeenCalled();
  });

  it('past the longest days: nothing is chosen for her, and nothing can be saved before she chooses', async () => {
    const on = await show(STATES['past-longest']);
    for (const id of ['usual', 'longest', 'other'])
      expect(screen.getByTestId(`last-day-${id}`).props.accessibilityState.checked).toBe(false);
    await fireEvent.press(screen.getByTestId('last-day-save'));
    expect(on.onLastDay).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('last-day-usual'));
    await fireEvent.press(screen.getByTestId('last-day-save'));
    expect(on.onLastDay.mock.calls[0][0]).toBe('2027-02-18');
  });

  it('another day: saved only once a day is picked', async () => {
    const on = await show(STATES['past-longest']);
    await fireEvent.press(screen.getByTestId('last-day-other'));
    await fireEvent.press(screen.getByTestId('last-day-save'));
    expect(on.onLastDay).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('last-day-2027-02-20'));
    await fireEvent.press(screen.getByTestId('last-day-save'));
    expect(on.onLastDay.mock.calls[0][0]).toBe('2027-02-20');
  });

  it('started offline: it waits to be sent, and corrections wait for a connection', async () => {
    const on = await show(STATES.offline);
    expect(screen.getByText('Will sync')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rayhanah-edit-2027-01-17'));
    expect(on.onEdit).not.toHaveBeenCalled();
  });

  it('longer than usual: she is asked, and the two answers are the only ones', async () => {
    const on = await show(STATES.still);
    await fireEvent.press(screen.getByTestId('still-yes'));
    expect(on.onStillGoing).toHaveBeenCalled();
    expect(screen.queryByTestId('rayhanah-end')).toBeNull();
  });

  it('after her choice: prayers are open while the bleeding goes on, and she can change it', async () => {
    await show(STATES.open);
    expect(screen.getByTestId('rayhanah-prayers-open')).toBeTruthy();
    expect(screen.getByText('since 19 Feb')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('last-day-change'));
    expect(screen.getByTestId('last-day-usual').props.accessibilityState.checked).toBe(true);
  });

  it('expecting: the week, and no start of a period', async () => {
    await show(STATES.expecting);
    expect(screen.getByText('Week 20')).toBeTruthy();
    expect(screen.queryByTestId('rayhanah-start')).toBeNull();
  });

  it('expected dates: the day, the heads-up in the last week, and the part of Ramadan it may take', async () => {
    await show(STATES.expected);
    expect(screen.getByText('14 Feb')).toBeTruthy();
    expect(screen.queryByText(/days until/)).toBeNull();
    expect(screen.getByText('Fasts 7 to 13 of Ramadan')).toBeTruthy();
    await show(STATES.soon);
    expect(screen.getByText('~2 days until your expected period')).toBeTruthy();
    // 28 days for everyone: it does not pass for her own rhythm.
    expect(screen.getByText(/Your own rhythm is not known yet/)).toBeTruthy();
  });

  it('a passed estimate says so and plans nothing', async () => {
    await show(STATES.late);
    expect(screen.getByTestId('expected-passed')).toBeTruthy();
    expect(screen.queryByTestId('ramadan-plan')).toBeNull();
  });

  it('a running period can be corrected, but not offline', async () => {
    const on = await show(STATES['on-days']);
    await fireEvent.press(screen.getByTestId('rayhanah-edit-active'));
    expect(on.onEditActive).toHaveBeenCalled();
  });

  it('never read and offline: it says so and can try again', async () => {
    const on = await show(STATES['on-days'], { record: undefined, offline: true, fasts: null });
    await fireEvent.press(screen.getByText('Try again'));
    expect(on.onAgain).toHaveBeenCalled();
  });

  it('in Bangla the numbers are Bangla too', async () => {
    setLang('bn');
    await show(STATES['on-days']);
    expect(screen.getByText('দিন ৪')).toBeTruthy();
  });
});

describe('the school question', () => {
  it('has the majority position chosen already (owner, D60), and takes the other one', async () => {
    const onContinue = jest.fn();
    await render(<SchoolQuestion onContinue={onContinue} />);
    await fireEvent.press(screen.getByTestId('school-continue'));
    expect(onContinue).toHaveBeenLastCalledWith('majority');
    await fireEvent.press(screen.getByTestId('school-hanafi'));
    await fireEvent.press(screen.getByTestId('school-continue'));
    expect(onContinue).toHaveBeenLastCalledWith('hanafi');
  });
});

describe('words', () => {
  it('says what each last day means', () => {
    const q = { latest: '2027-02-22' };
    const today = '2027-02-22';
    expect(lastDayEffect('2027-02-22', q, today)).toEqual({ kind: 'tomorrow' });
    expect(lastDayEffect('2027-02-21', q, today)).toEqual({ kind: 'today' });
    expect(lastDayEffect('2027-02-18', q, today)).toEqual({
      kind: 'past',
      from: '2027-02-19',
      past: 3,
    });
    // It ended on the 20th: the days after it already count.
    expect(lastDayEffect('2027-02-18', { latest: '2027-02-20' }, today)).toMatchObject({ past: 2 });
    expect(lastDayEffect('2027-02-20', { latest: '2027-02-20' }, today)).toEqual({
      kind: 'from',
      from: '2027-02-21',
    });
  });

  it('writes a span once per month and year', () => {
    const today = '2027-02-22';
    expect(spanText('2027-02-15', '2027-02-15', today, 'en')).toBe('15 Feb');
    expect(spanText('2027-02-15', '2027-02-21', today, 'en')).toBe('15 – 21 Feb');
    expect(spanText('2027-01-28', '2027-02-03', today, 'en')).toBe('28 Jan – 3 Feb');
    expect(spanText('2026-12-20', '2026-12-26', today, 'en')).toBe('20 – 26 Dec 2026');
    expect(spanText('2026-12-28', '2027-01-03', today, 'en')).toBe('28 Dec 2026 – 3 Jan');
  });
});

describe('her month calendar', () => {
  const label = (d: string) => screen.getByTestId(`her-day-${d}`).props.accessibilityLabel;

  it('says what each day is, and when the next period may begin', async () => {
    await show(STATES.calendar);
    // 14 February is the next start by the server; seven days.
    for (const d of ['2027-02-14', '2027-02-20'])
      expect(label(d)).toMatch(/Expected period, only an estimate/);
    expect(label('2027-02-13')).not.toMatch(/Expected/);
    expect(label('2027-02-21')).not.toMatch(/Expected/);
    expect(label('2027-02-04')).toMatch(/^Today, .*Day 19 of your cycle/);
    expect(screen.getByText(/^Your next period may begin around/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('her-day-2027-02-14'));
    expect(screen.getByText('Expected period, only an estimate.')).toBeTruthy();
    // Back to her noted days.
    await fireEvent.press(screen.getByTestId('her-calendar-prev'));
    expect(label('2027-01-17')).toMatch(/Period, day 1\.$/);
    expect(label('2027-01-23')).toMatch(/Period, day 7\.$/);
    expect(label('2027-01-30')).toMatch(/Possible fertile day/);
    expect(label('2027-01-31')).toMatch(/Estimated ovulation/);
  });

  it('fertile days only when she asks, and the switch is hers', async () => {
    const on = await show(STATES.calendar, { fertile: false });
    expect(screen.queryByText('Fertile days, estimate')).toBeNull();
    await fireEvent(screen.getByTestId('setting-fertile'), 'valueChange', true);
    expect(on.onFertile).toHaveBeenCalledWith(true);
  });

  it('without any period noted there is no calendar', async () => {
    await show(STATES.empty);
    expect(screen.queryByTestId('her-calendar')).toBeNull();
  });
});
