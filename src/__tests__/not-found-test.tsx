import { act, fireEvent, render, screen } from '@testing-library/react-native';

import NotFound from '@/app/+not-found';
import { setLang } from '@/features/settings/langStore';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

it('a link to no page: the website’s words in both languages, and a way home', async () => {
  await render(<NotFound />);
  expect(screen.getByText('Page not found')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
  expect(mockReplace).toHaveBeenCalledWith('/');
  await act(async () => setLang('bn'));
  expect(screen.getByText('পৃষ্ঠা পাওয়া যায়নি')).toBeTruthy();
  await act(async () => setLang('en'));
});
