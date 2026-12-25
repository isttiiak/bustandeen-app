import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  sizeText,
  totalsOf,
  type DownloadItem,
  type Downloads,
} from '@/features/quran/logic/downloads';
import { DownloadsScreen } from '@/features/quran/screens/DownloadsScreen';
import { ReciterDownloadsScreen } from '@/features/quran/screens/ReciterDownloadsScreen';
import { setLang } from '@/features/settings/langStore';
import { i18n } from '@/lib/i18n';

// P6-17: the design of the downloads screens. Nothing is downloaded yet.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const MB = 1e6;
function fake(items: Record<number, Partial<DownloadItem>> = {}, more: Partial<Downloads> = {}) {
  const downloads: Downloads = {
    item: (r, n) => ({
      phase: 'none',
      got: 0,
      size: 10 * MB,
      ...(r === 'abdulbasit' ? items[n] : {}),
    }),
    free: 5000 * MB,
    wifiOnly: true,
    held: null,
    setWifiOnly: jest.fn(),
    start: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    ...more,
  };
  return downloads;
}
const open = (downloads: Downloads) =>
  render(<ReciterDownloadsScreen downloads={downloads} reciter="abdulbasit" onBack={jest.fn()} />);

beforeEach(() => setLang('en'));

it('writes sizes as people read them, in both languages', async () => {
  const en = [0.6, 9.94, 86.9, 999.4, 1141].map((n) =>
    sizeText(n * MB, 'en', i18n.getFixedT('en'))
  );
  expect(en).toEqual(['0.6 MB', '9.9 MB', '87 MB', '999 MB', '1.1 GB']);
  expect(sizeText(1000, 'en', i18n.getFixedT('en'))).toBe('0.1 MB');
  expect(sizeText(0, 'en', i18n.getFixedT('en'))).toBe('0 MB');
  expect(sizeText(86.9 * MB, 'bn', i18n.getFixedT('bn'))).toBe('৮৭ এমবি');
});

it('counts halves as space used, but not as a surah that is there', async () => {
  const sum = totalsOf(
    fake({
      1: { phase: 'done', got: 10 * MB },
      2: { phase: 'paused', got: 4 * MB },
      3: { phase: 'waiting' },
    }),
    'abdulbasit'
  );
  expect(sum.done).toEqual([1]);
  expect(sum.active).toEqual([3]);
  expect(sum.rest).toHaveLength(113);
  expect(sum.bytes).toBe(14 * MB);
  expect(sum.toCome).toBe(1126 * MB);
});

it('says what each reciter has, and opens one', async () => {
  const onReciter = jest.fn();
  await render(
    <DownloadsScreen
      downloads={fake({ 1: { phase: 'done', got: 10 * MB } })}
      onBack={jest.fn()}
      onReciter={onReciter}
    />
  );
  expect(screen.getByText('1 of 114 surahs · 10 MB')).toBeTruthy();
  expect(screen.getAllByText('Nothing downloaded yet')).toHaveLength(6);
  await fireEvent.press(screen.getByTestId('downloads-abdulbasit'));
  expect(onReciter).toHaveBeenCalledWith('abdulbasit');
});

it('downloads all only after a yes that names the size', async () => {
  const downloads = fake({ 1: { phase: 'done', got: 10 * MB } });
  await open(downloads);
  await fireEvent.press(screen.getByTestId('download-all'));
  expect(downloads.start).not.toHaveBeenCalled();
  expect(screen.getByText(/113 surahs, 1\.1 GB/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('download-all-yes'));
  expect(downloads.start).toHaveBeenCalledWith(
    'abdulbasit',
    Array.from({ length: 113 }, (_, i) => i + 2)
  );
});

it('does not offer all of it without the room', async () => {
  await open(fake({}, { free: 38 * MB }));
  await fireEvent.press(screen.getByTestId('download-all'));
  expect(screen.getByText(/this phone has 38 MB free/)).toBeTruthy();
  expect(screen.queryByTestId('download-all-yes')).toBeNull();
});

it.each([
  ['none', 'Download Al-Faatiha', 'start'],
  ['waiting', 'Cancel Al-Faatiha', 'pause'],
  ['running', 'Pause Al-Faatiha', 'pause'],
  ['paused', 'Continue Al-Faatiha', 'start'],
  ['failed', 'Continue Al-Faatiha', 'start'],
] as const)('a surah that is %s: %s', async (phase, label, does) => {
  const downloads = fake({ 1: { phase, got: phase === 'none' ? 0 : 3 * MB } });
  await open(downloads);
  await fireEvent.press(screen.getByLabelText(label));
  expect(downloads[does]).toHaveBeenCalledWith('abdulbasit', [1]);
});

it('deletes only after a yes that names what goes', async () => {
  const downloads = fake({ 1: { phase: 'done', got: 10 * MB } });
  await open(downloads);
  await fireEvent.press(screen.getByLabelText('Delete Al-Faatiha'));
  expect(screen.getByText(/Al-Faatiha, Abdul Basit \(Murattal\), 10 MB/)).toBeTruthy();
  expect(downloads.remove).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('download-delete-yes'));
  expect(downloads.remove).toHaveBeenCalledWith('abdulbasit', [1]);
});
