import { getSurah, type AyahSpot } from '@/content/quran/text';
import type { OpenedSound, OpenSound, Sound } from '@/platform/recitation';

import type { Recitation } from '../api/recitation';
import type { ReciterId } from './reciters';

// Recites one āyah at a time in the reader (web `useAyahPlayer`). An āyah is a stretch of its surah's recording, cut by Quran
// Foundation's own times (D49), so no other host is needed, and going on to the next āyah is simply playing on.

/** How often the player tells where it is: an āyah is stopped at its end this exactly. */
export const RECITE_UPDATE_MS = 100;
/** Half an update early is as near as it gets. */
const LEAD_SEC = RECITE_UPDATE_MS / 2000;

export type RecitePhase = 'loading' | 'playing' | 'paused';

export interface Reciting extends AyahSpot {
  phase: RecitePhase;
  /** By a tap, not by going on from the āyah before. */
  asked: boolean;
}

export interface AyahRecitationDeps {
  reciter: () => ReciterId;
  speed: () => number;
  names: (surah: number, reciter: ReciterId) => { title: string; artist: string };
  recitation: (reciter: ReciterId, surah: number) => Promise<Recitation>;
  open: (sound: OpenSound) => Promise<OpenedSound>;
  /** Heard to its end: the āyah of the same surah to go on with, or null to stop. */
  next: (heard: AyahSpot) => AyahSpot | null;
  /** Told each time the player says where it is, also with the phone locked. */
  onPlaying: (playing: boolean) => void;
  /** The recording could not be loaded or played on. */
  onFailed: () => void;
}

/** Seconds in the recording; null when it has no times for the āyah. The last āyah ends with the recording. */
export function stretchOf(
  times: Recitation['ayat'],
  { surah, ayah }: AyahSpot
): { from: number; to: number } | null {
  const i = times.findIndex(([n]) => n === ayah);
  const own = times[i];
  if (!own) return null;
  const after = times[i + 1];
  if (!after) {
    return ayah === getSurah(surah)?.ayahs ? { from: own[1] / 1000, to: Infinity } : null;
  }
  // In the middle of the pause: neither the echo of this āyah nor the start of the next one is cut.
  return { from: own[1] / 1000, to: Math.max(own[2], (own[2] + after[1]) / 2) / 1000 };
}

export function createAyahRecitation(deps: AyahRecitationDeps) {
  let state: Reciting | null = null;
  const listeners = new Set<() => void>();
  const set = (next: Reciting | null) => {
    const same =
      state?.surah === next?.surah && state?.ayah === next?.ayah && state?.phase === next?.phase;
    if (same && state?.asked === next?.asked) return;
    state = next;
    listeners.forEach((l) => l());
  };

  let sound: OpenedSound | null = null;
  let file: { surah: number; reciter: ReciterId; times: Recitation['ayat'] } | null = null;
  let stretch = { from: 0, to: Infinity };
  /** The player has been inside the stretch: only then can it leave it. After a move it may still tell the old place. */
  let inside = false;
  /** Each opening has its number: an answer for an older one is dropped. */
  let turn = 0;

  function close(): void {
    turn++;
    deps.onPlaying(false);
    sound?.close();
    sound = null;
    file = null;
  }

  function stop(): void {
    close();
    set(null);
  }

  function failed(): void {
    stop();
    deps.onFailed();
  }

  function onEnd(): void {
    if (!state || !file) return;
    const { surah, ayah } = state;
    const next = deps.next({ surah, ayah });
    // The answer may have stopped it.
    if (!state) return;
    if (!next) return stop();
    const on = stretchOf(file.times, next);
    // Another reciter was chosen meanwhile: heard from the next āyah on (web).
    if (!on || !sound || next.surah !== file.surah || deps.reciter() !== file.reciter) {
      void recite(next, false);
      return;
    }
    stretch = on;
    inside = false;
    set({ ...next, phase: state.phase, asked: false });
  }

  function onSound(s: Sound): void {
    if (!state) return;
    deps.onPlaying(s.playing);
    if (s.ended) return onEnd();
    if (s.at < stretch.to) inside = true;
    else if (inside) return onEnd();
    // Before it plays for the first time it is still loading, not paused.
    const still = state.phase === 'loading' ? 'loading' : 'paused';
    set({ ...state, phase: s.playing ? 'playing' : s.buffering ? 'loading' : still });
    if (inside && stretch.to - s.at <= LEAD_SEC * deps.speed()) onEnd();
  }

  async function recite({ surah, ayah }: AyahSpot, asked = true): Promise<void> {
    const reciter = deps.reciter();
    if (sound && file?.surah === surah && file.reciter === reciter) {
      const to = stretchOf(file.times, { surah, ayah });
      if (!to) return failed();
      stretch = to;
      inside = false;
      set({ surah, ayah, asked, phase: 'loading' });
      sound.seek(to.from);
      sound.play();
      return;
    }
    close();
    const mine = turn;
    set({ surah, ayah, asked, phase: 'loading' });
    try {
      const { url, ayat } = await deps.recitation(reciter, surah);
      if (mine !== turn) return;
      const to = stretchOf(ayat, { surah, ayah });
      if (!to) return failed();
      stretch = to;
      inside = false;
      file = { surah, reciter, times: ayat };
      const opened = await deps.open({
        url,
        ...deps.names(surah, reciter),
        from: to.from,
        speed: deps.speed(),
        updateMs: RECITE_UPDATE_MS,
        onSound: (s) => {
          if (mine === turn) onSound(s);
        },
        onFailed: () => {
          if (mine === turn) failed();
        },
      });
      // Stopped, or another āyah was chosen, while it was opening.
      if (mine !== turn) opened.close();
      else sound = opened;
    } catch {
      if (mine === turn) failed();
    }
  }

  return {
    get: () => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    recite: (spot: AyahSpot) => void recite(spot),
    stop,
    /** Pause, or go on from the same word. */
    toggle(): void {
      if (state?.phase === 'paused') sound?.play();
      else sound?.pause();
    },
    /** At once in what is playing. */
    setSpeed: (speed: number) => sound?.setSpeed(speed),
  };
}

export type AyahRecitation = ReturnType<typeof createAyahRecitation>;
