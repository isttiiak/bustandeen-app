import { openSound, type OpenSound } from '@/platform/recitation';

// P6-15: the two faults of expo-audio found in the trial (P6-14) stay covered, and only one recitation plays.

const mockLists: ReturnType<typeof mockList>[] = [];
function mockList() {
  let tell: ((s: object) => void) | null = null;
  const calls: string[] = [];
  let arrive: () => void = () => undefined;
  return {
    calls,
    tell: (s: object) => tell?.(s),
    arrive: () => arrive(),
    playbackRate: 1,
    addListener: (_name: string, l: (s: object) => void) => {
      tell = l;
      return { remove: () => (tell = null) };
    },
    play: () => void calls.push('play'),
    pause: () => void calls.push('pause'),
    seekTo: (s: number) => {
      calls.push(`seek ${s}`);
      return new Promise<void>((r) => (arrive = r));
    },
    setActiveForLockScreen: () => void calls.push('lock on'),
    clearLockScreenControls: () => void calls.push('lock off'),
    destroy: () => void calls.push('destroy'),
    release: () => void calls.push('release'),
  };
}
const mockMode = jest.fn();
jest.mock('expo-audio', () => ({
  setAudioModeAsync: async (m: object) => mockMode(m),
  createAudioPlaylist: () => {
    const l = mockList();
    mockLists.push(l);
    return l;
  },
}));

const status = {
  playing: true,
  isBuffering: false,
  currentTime: 3,
  duration: 9,
  didJustFinish: false,
};
const sound = (more: Partial<OpenSound> = {}) => ({
  url: 'https://download.quranicaudio.com/1.mp3',
  title: 'Al-Fatihah',
  artist: 'x',
  speed: 1.25,
  onSound: jest.fn(),
  onFailed: jest.fn(),
  ...more,
});
beforeEach(() => void (mockLists.length = 0));

it('plays on in the background, alone, and is stopped before it is destroyed', async () => {
  const opened = await openSound(sound());
  expect(mockMode).toHaveBeenCalledWith({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'doNotMix',
  });
  const [list] = mockLists;
  expect(list!.playbackRate).toBe(1.25);
  opened.close();
  opened.close();
  opened.play();
  expect(list!.calls).toEqual(['lock on', 'play', 'pause', 'lock off', 'destroy', 'release']);
});

it('opening another closes the one before', async () => {
  await openSound(sound());
  await openSound(sound());
  expect(mockLists[0]!.calls).toContain('release');
  expect(mockLists[1]!.calls).toEqual(['lock on', 'play']);
});

it('an error closes this player and is told once; it is never played again', async () => {
  const s = sound();
  await openSound(s);
  const [list] = mockLists;
  list!.tell({ ...status, error: { message: 'x' } });
  list!.tell({ ...status, error: { message: 'x' } });
  expect(s.onFailed).toHaveBeenCalledTimes(1);
  expect(s.onSound).not.toHaveBeenCalled();
  expect(list!.calls.at(-1)).toBe('release');
});

it('says nothing of the old place while it moves to another', async () => {
  const s = sound({ from: 120 });
  await openSound(s);
  const [list] = mockLists;
  expect(list!.calls).toEqual(['lock on', 'seek 120', 'play']);
  list!.tell(status);
  expect(s.onSound).not.toHaveBeenCalled();
  list!.arrive();
  await Promise.resolve();
  await Promise.resolve();
  list!.tell({ ...status, currentTime: 120.5 });
  expect(s.onSound).toHaveBeenCalledWith(expect.objectContaining({ at: 120.5, duration: 9 }));
});
