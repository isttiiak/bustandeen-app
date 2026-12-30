import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { WeekStrip } from '@/features/salat/components/WeekStrip';
import { stripDates } from '@/features/salat/logic/calendar';
import { haptic } from '@/ui/haptics';
import { PressableScale } from '@/ui/PressableScale';

jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
// Counts how often a day is drawn.
jest.mock('@/ui/PressableScale', () => {
  const actual = jest.requireActual<typeof import('@/ui/PressableScale')>('@/ui/PressableScale');
  return { PressableScale: jest.fn(actual.PressableScale) };
});

// The wheel of days under the Salat arch: 54 wide a day, today at 0, older days to the left (a larger offset).
const TODAY = '2026-12-24';
const STEP = 54;
const onPick = jest.fn();
const felt = () => (haptic as jest.Mock).mock.calls.map(([k]) => k as string);

const show = (selected = TODAY) => (
  <WeekStrip
    days={stripDates(TODAY, null).map((date) => ({ date, completed: 0, total: 5 }))}
    excused={new Set()}
    known
    since={null}
    selected={selected}
    today={TODAY}
    weekday={() => 'T'}
    dayNumber={(d) => String(Number(d.slice(8)))}
    num={String}
    dayName={(d) => d}
    onPick={onPick}
  />
);
type Part = 'onBeginDrag' | 'onScroll' | 'onEndDrag' | 'onMomentumEnd';
const wheel = () => screen.getByTestId('day-wheel');
const move = (on: Part, x: number) =>
  fireEvent.scroll(wheel(), {
    on,
    nativeEvent: { contentOffset: { x, y: 0 }, velocity: { x: 0 } },
  });

beforeEach(() => jest.clearAllMocks());

it('turned by hand: a tick for each day that goes by, and the day where it stops is opened', async () => {
  await render(show());
  await move('onBeginDrag', 0);
  for (const x of [10, 40, 70, 100, 3 * STEP]) await move('onScroll', x);
  expect(felt()).toEqual(['scroll', 'scroll', 'scroll']);
  expect(onPick).not.toHaveBeenCalled();
  await move('onMomentumEnd', 3 * STEP);
  expect(onPick.mock.calls).toEqual([['2026-12-21']]);
  expect(felt().at(-1)).toBe('select');
});

it('let go exactly on a day it opens it; between two days it waits for the wheel to stop', async () => {
  await render(show());
  await move('onBeginDrag', 0);
  await move('onEndDrag', 1.4 * STEP);
  expect(onPick).not.toHaveBeenCalled();
  await move('onEndDrag', 2 * STEP);
  expect(onPick.mock.calls).toEqual([['2026-12-22']]);
});

it('opens the day as soon as it rests there, and only once', async () => {
  await render(show());
  await move('onBeginDrag', 0);
  await move('onScroll', 60);
  await move('onScroll', 60); // held still by the finger: not yet
  expect(onPick).not.toHaveBeenCalled();
  await move('onEndDrag', 60);
  await move('onScroll', STEP + 0.2);
  expect(onPick).not.toHaveBeenCalled();
  await move('onScroll', STEP);
  expect(onPick.mock.calls).toEqual([['2026-12-23']]);
  await screen.rerender(show('2026-12-23'));
  await move('onMomentumEnd', STEP);
  expect(onPick).toHaveBeenCalledTimes(1);
});

it('turning by itself it neither ticks nor opens a day, and past the end it stays on today', async () => {
  await render(show());
  await move('onScroll', 5 * STEP);
  await move('onMomentumEnd', 5 * STEP);
  expect(felt()).toEqual([]);
  expect(onPick).not.toHaveBeenCalled();
  await move('onBeginDrag', 0);
  await move('onMomentumEnd', -30);
  expect(onPick).not.toHaveBeenCalled();
});

it('today says so, also when another day is chosen, and a tap opens a day', async () => {
  await render(show('2026-12-22'));
  expect(screen.getByText('Today')).toBeTruthy();
  expect(wheel().props.contentOffset).toEqual({ x: 2 * STEP, y: 0 });
  await fireEvent.press(screen.getByTestId('week-day-2026-12-23'));
  expect(onPick).toHaveBeenCalledWith('2026-12-23');
});

it('the next days fill the empty side: seen only, never opened, and the newest day stays today', async () => {
  await render(show());
  expect(screen.queryByTestId('days-ahead')).toBeNull(); // hidden from a screen reader
  const ahead = screen.getByTestId('days-ahead', { includeHiddenElements: true });
  expect(ahead.props.pointerEvents).toBe('none');
  for (const day of ['25', '26', '27', '28', '29', '30'])
    expect(within(ahead).getByText(day, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('week-day-2026-12-25', { includeHiddenElements: true })).toBeNull();
  expect(wheel().props.data[0]).toBe(TODAY);
});

it('another day in the middle draws only the day that was chosen and the one that is, and a tap still reaches the page', async () => {
  await render(show());
  const drawn = PressableScale as unknown as jest.Mock;
  expect(drawn.mock.calls.length).toBeGreaterThan(5);
  drawn.mockClear();
  await screen.rerender(show('2026-12-22'));
  expect(drawn).toHaveBeenCalledTimes(2);
  await fireEvent.press(screen.getByTestId('week-day-2026-12-23'));
  expect(onPick).toHaveBeenCalledWith('2026-12-23');
});
