import { fireEvent, render, screen } from '@testing-library/react-native';

import { RayhanahHomeRow } from '@/features/rayhanah/components/HomeRow';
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
