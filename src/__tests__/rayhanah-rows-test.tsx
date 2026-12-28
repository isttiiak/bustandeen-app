import { fireEvent, render, screen } from '@testing-library/react-native';

import { RayhanahHomeRow } from '@/features/rayhanah/components/HomeRow';
import { RayhanahMoreRow } from '@/features/rayhanah/components/MoreRow';
import { STATES } from '@/features/rayhanah/dev/fixtures';

// The way in from Home: for a signed-in sister only, and never in discreet mode (rule 7).

let mockStatus = 'signed_in';
let mockGender: string | null = 'female';
let mockDiscreet = false;
let mockHer: { record: unknown; today: string };
const mockRead = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/features/auth/store', () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock('@/features/auth/profile', () => ({ useAccountGender: () => mockGender }));
jest.mock('@/features/rayhanah/hooks/useRayhanahExcuse', () => ({
  useDiscreet: () => mockDiscreet,
}));
jest.mock('@/features/rayhanah/hooks/useRayhanah', () => ({
  useRayhanah: () => {
    mockRead();
    return mockHer;
  },
}));

beforeEach(() => {
  mockStatus = 'signed_in';
  mockGender = 'female';
  mockDiscreet = false;
  mockHer = STATES['on-days'];
  mockRead.mockClear();
});
const shown = () => screen.queryByTestId('home-rayhanah') !== null;

it('on her days it names the day and opens her page', async () => {
  await render(<RayhanahHomeRow />);
  expect(screen.getByText(/Rayhanah day 4/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-rayhanah'));
  expect(mockPush).toHaveBeenCalledWith('/rayhanah');
});

it('two days before an expected period it says so; on other days there is no row', async () => {
  mockHer = STATES.soon;
  await render(<RayhanahHomeRow />);
  expect(screen.getByText('Your period may begin in ~2 days')).toBeTruthy();
  mockHer = STATES['off-days'];
  await render(<RayhanahHomeRow />);
  expect(shown()).toBe(false);
});

it('is not there in discreet mode', async () => {
  mockDiscreet = true;
  await render(<RayhanahHomeRow />);
  expect(shown()).toBe(false);
});

it.each([
  ['a guest', 'signed_out', null],
  ['a brother', 'signed_in', 'male'],
  ['someone who has not said', 'signed_in', null],
])('for %s nothing is read', async (_who, status, gender) => {
  mockStatus = status;
  mockGender = gender;
  await render(<RayhanahHomeRow />);
  expect(shown()).toBe(false);
  expect(mockRead).not.toHaveBeenCalled();
});

describe('the row in More', () => {
  const dot = () => screen.queryByTestId('more-rayhanah-dot') !== null;
  /** From 1 February and still going: past the longest days, the last excused day not chosen. */
  const long = (lastExcusedDay: string | null, endDate: string | null = null) => {
    const { record } = STATES['on-days'];
    const startDate = '2027-02-01';
    return {
      today: '2027-02-22',
      record: {
        ...record,
        active: endDate
          ? null
          : { ...record.active, startDate, dayCount: 22, beyondMax: true, lastExcusedDay },
        logs: [{ ...record.logs[0], startDate, endDate, lastExcusedDay }],
      },
    };
  };

  it('discreet: a question that waits is a dot, and a screen reader hears it without what it is about', async () => {
    mockDiscreet = true;
    mockHer = long(null);
    await render(<RayhanahMoreRow />);
    expect(dot()).toBe(true);
    expect(screen.getByRole('button', { name: 'Wellness, something to answer' })).toBeTruthy();
    expect(screen.queryByText(/Rayhanah|period/i)).toBeNull();
  });

  it('discreet: also for a period that ended late', async () => {
    mockDiscreet = true;
    mockHer = long(null, '2027-02-20');
    await render(<RayhanahMoreRow />);
    expect(dot()).toBe(true);
  });

  it('discreet: also when her page asks "Is it still going?"', async () => {
    mockDiscreet = true;
    mockHer = STATES.still;
    await render(<RayhanahMoreRow />);
    expect(dot()).toBe(true);
  });

  it('discreet: no dot once she has answered, on ordinary days, or before her days are read', async () => {
    mockDiscreet = true;
    for (const her of [
      long('2027-02-15'),
      STATES['on-days'],
      STATES['off-days'],
      { record: undefined, today: '2027-02-22' },
    ]) {
      mockHer = her;
      await render(<RayhanahMoreRow />);
      expect(dot()).toBe(false);
      expect(screen.getByRole('button', { name: 'Wellness' })).toBeTruthy();
      await screen.unmount();
    }
  });

  it('outside discreet mode Home asks, so there is no dot', async () => {
    mockHer = long(null);
    await render(<RayhanahMoreRow />);
    expect(dot()).toBe(false);
    expect(screen.getByRole('button', { name: 'Rayhanah Cycle' })).toBeTruthy();
  });

  it('a brother has no row, and nothing is read', async () => {
    mockGender = 'male';
    await render(<RayhanahMoreRow />);
    expect(screen.queryByTestId('more-rayhanah')).toBeNull();
    expect(mockRead).not.toHaveBeenCalled();
  });
});
