import { render } from '@testing-library/react-native';

import { RayhanahScreen } from '@/features/rayhanah/screens/RayhanahScreen';
import { RayhanahSettingsScreen } from '@/features/rayhanah/screens/RayhanahSettingsScreen';
import { holdPrivateScreen } from '@/platform/privateScreen';

const mockSet = jest.fn((_on: boolean) => Promise.resolve());
jest.mock('../../modules/bustan-private-screen', () => ({
  __esModule: true,
  default: { setPrivate: (on: boolean) => mockSet(on) },
}));

// Her pages ask while they are in front. What stands on them is tested elsewhere: here nobody's days are read yet.
const mockHer = { female: true, today: '2026-12-31', record: null as null, failed: false };
jest.mock('@/features/auth/store', () => ({ useAuth: () => ({ status: 'signed_in' }) }));
jest.mock('@/features/auth/profile', () => ({
  useProfileKnown: () => true,
  useAccountName: () => null,
}));
jest.mock('@/features/rayhanah/hooks/useRayhanah', () => ({
  useRayhanah: () => mockHer,
  useCycleEdit: () => ({}),
  useSetPregnancy: () => ({}),
}));
jest.mock('@/features/rayhanah/hooks/useHerChoices', () => ({
  useDiscreetChoice: () => [false, jest.fn()],
  useCalendarFlowersChoice: () => [false, jest.fn()],
  useFertileDaysChoice: () => [false, jest.fn()],
}));
jest.mock('@/features/rayhanah/store', () => ({
  cycleWrites: () => ({ dismissDropped: jest.fn() }),
}));
jest.mock('@/features/fasting/store', () => ({ fastingWrites: jest.fn() }));
jest.mock('@/features/fasting/hooks/useFastDayRule', () => ({ useRamadanWindow: () => null }));
jest.mock('@/features/fasting/hooks/useFastingWrites', () => ({ useFastDay: () => ({}) }));
jest.mock('@/features/fasting/hooks/useFastsToMakeUp', () => ({
  useFastsToMakeUp: () => ({ known: false, left: 0, entered: 0, enteredLeft: 0, dates: [] }),
}));
jest.mock('@/features/hijri/store', () => ({ useHijriRev: () => 0 }));
jest.mock('@/ui/Overlays', () => ({
  useToast: () => ({ show: jest.fn() }),
  Sheet: () => null,
}));
jest.mock('@/features/rayhanah/components/RayhanahPage', () => ({ RayhanahPage: () => null }));
jest.mock('expo-router', () => ({
  Redirect: () => null,
  useRouter: () => ({}),
  useFocusEffect: (run: () => () => void) => jest.requireActual('react').useEffect(run, [run]),
}));

beforeEach(() => {
  mockSet.mockClear();
  mockHer.female = true;
});

describe('a private page', () => {
  it('stays private until the last page that asked is gone', () => {
    const page = holdPrivateScreen();
    const over = holdPrivateScreen();
    expect(mockSet.mock.calls).toEqual([[true]]);
    page();
    page();
    expect(mockSet).toHaveBeenCalledTimes(1);
    over();
    expect(mockSet.mock.calls).toEqual([[true], [false]]);
  });

  it.each([
    ['Rayhanah', RayhanahScreen],
    ['Rayhanah settings', RayhanahSettingsScreen],
  ])('%s asks for it while it is open', async (_name, Screen) => {
    const { unmount } = await render(<Screen />);
    expect(mockSet.mock.calls).toEqual([[true]]);
    await unmount();
    expect(mockSet.mock.calls).toEqual([[true], [false]]);
  });

  it('is never asked for by someone who is sent back to Home', async () => {
    mockHer.female = false;
    await render(<RayhanahScreen />);
    expect(mockSet).not.toHaveBeenCalled();
  });
});
