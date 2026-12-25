import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';

// The app's one way to play a recitation (D48, measured in P6-14). It plays on with the screen off and shows on the lock screen.
// Only one plays at a time: opening another closes the one before.

export interface Sound {
  playing: boolean;
  /** Waiting for the connection. */
  buffering: boolean;
  /** Seconds. */
  at: number;
  /** Seconds; 0 until the file is known. */
  duration: number;
  /** The file has just been played to its end. */
  ended: boolean;
}

export interface OpenSound {
  url: string;
  /** For the lock screen. */
  title: string;
  artist: string;
  /** Start here (seconds). */
  from?: number;
  speed: number;
  /** How often `onSound` is told; twice a second when left out. */
  updateMs?: number;
  /** Also with the screen off, where the app's own timers rest: time is counted from here. */
  onSound: (sound: Sound) => void;
  /** The file could not be loaded or played on. This player is closed then. */
  onFailed: () => void;
}

export interface OpenedSound {
  play: () => void;
  pause: () => void;
  seek: (sec: number) => void;
  setSpeed: (speed: number) => void;
  close: () => void;
}

const UPDATE_MS = 500;
let current: OpenedSound | null = null;

/** Opens the file and plays it. */
export async function openSound(sound: OpenSound): Promise<OpenedSound> {
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    // A call or another app's sound pauses it; without this there are no lock-screen buttons either.
    interruptionMode: 'doNotMix',
  });
  current?.close();

  const list = createAudioPlaylist({
    sources: [{ uri: sound.url }],
    updateInterval: sound.updateMs ?? UPDATE_MS,
  });
  let closed = false;
  /** Moves under way: until they are done the player still tells the old place. */
  let moving = 0;

  const opened: OpenedSound = {
    play: () => {
      if (!closed) list.play();
    },
    pause: () => {
      if (!closed) list.pause();
    },
    seek(sec) {
      if (closed) return;
      moving++;
      const done = () => void moving--;
      list.seekTo(sec).then(done, done);
    },
    setSpeed(speed) {
      if (!closed) list.playbackRate = speed;
    },
    close() {
      if (closed) return;
      closed = true;
      if (current === opened) current = null;
      updates.remove();
      // `destroy` alone lets the sound play on (P6-14): stop it first, and let go of the native object last.
      list.pause();
      list.clearLockScreenControls();
      list.destroy();
      list.release();
    },
  };

  const updates = list.addListener('playlistStatusUpdate', (s) => {
    if (closed) return;
    // Sent on an error, but missing from the package's types.
    if ((s as { error?: unknown }).error) {
      // After an error this player never plays again (P6-14): the next try needs a new one.
      opened.close();
      sound.onFailed();
      return;
    }
    if (moving > 0) return;
    sound.onSound({
      playing: s.playing,
      buffering: s.isBuffering,
      at: s.currentTime,
      duration: Number.isFinite(s.duration) ? s.duration : 0,
      ended: s.didJustFinish,
    });
  });

  list.setActiveForLockScreen(true, {
    title: sound.title,
    artist: sound.artist,
    albumTitle: 'Bustandeen',
  });
  if (sound.from) opened.seek(sound.from);
  opened.setSpeed(sound.speed);
  list.play();
  current = opened;
  return opened;
}
