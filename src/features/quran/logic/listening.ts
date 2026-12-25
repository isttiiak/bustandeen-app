import { getSurah } from '@/content/quran/text';
import type { OpenedSound, OpenSound, Sound } from '@/platform/recitation';

import type { Recitation } from '../api/recitation';
import { LISTEN_RESUME_MIN_SEC } from '../listenPrefs';
import { ayahStretches, ListenMeter } from './listenMeter';
import type { ReciterId } from './reciters';
import { QuranSessionRecorder, type QuranSessionBody } from './session';
import type { ReadVars } from './writes';

// One visit to the Listen page (web `QuranAudioPlayer.tsx`, `useListenResume.ts`, `useQuranReadingSession.ts`): one surah at a
// time, with no going on to the next by itself. Everything is counted from the player's position, never from a timer: with the
// screen off the app's timers rest and the player still tells where it is (P6-14).

/** Āyāt are sent this many at a time, on every pause and on leaving (web). */
const BATCH = 5;
/** "Continue" starts a little before the saved second, so the word that was cut off is heard whole (web). */
export const REWIND_SEC = 2;
const PLACE_MS = 1000;
const SAVE_MS = 20_000;
/** Working out the day reads the place's prayer times: not on every look (web). */
const DAY_CHECK_MS = 20_000;
/** This much of a surah heard counts as the whole of it (web). */
const WHOLE = 0.9;

export type ListenPhase = 'idle' | 'loading' | 'playing' | 'paused' | 'failed';

export interface ListenState {
  surah: number;
  reciter: ReciterId;
  phase: ListenPhase;
  /** Seconds. */
  at: number;
  /** 0 until the recording is known. */
  duration: number;
  /** "Continue listening?": the second this surah was stopped at. */
  offer: number | null;
  /** Seconds listened in this visit that belong to today. */
  todaySec: number;
}

export interface ListeningDeps {
  /** The account this visit is counted for; null for a guest. */
  owner: string | null;
  /** The account signed in now: what was heard is never sent to another one. */
  account: () => string | null;
  /** The counter day (CLAUDE.md rule 5). */
  today: () => string;
  now: () => number;
  newId: () => string;
  /** "Count listening as āyāt". */
  countsAsAyat: () => boolean;
  speed: () => number;
  names: (surah: number, reciter: ReciterId) => { title: string; artist: string };
  recitation: (reciter: ReciterId, surah: number) => Promise<Recitation>;
  open: (sound: OpenSound) => Promise<OpenedSound>;
  place: {
    get: (surah: number, reciter: ReciterId) => number | null;
    save: (surah: number, reciter: ReciterId, sec: number, now: number) => void;
    clear: (surah: number) => void;
  };
  readAyat: (vars: ReadVars, day: string) => void;
  saveSession: (body: QuranSessionBody) => void;
  /** So many āyāt were just sent. */
  onSent: (count: number) => void;
}

export function createListening(deps: ListeningDeps, start: { surah: number; reciter: ReciterId }) {
  let state: ListenState = {
    ...start,
    phase: 'idle',
    at: 0,
    duration: 0,
    offer: deps.place.get(start.surah, start.reciter),
    todaySec: 0,
  };
  const listeners = new Set<() => void>();
  const set = (next: Partial<ListenState>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };

  const meter = new ListenMeter();
  /** Āyāt already taken in this listening of the surah. */
  const taken = new Set<number>();
  /** Sent back to the start and not heard yet: what plays next is a new listening. */
  let fromStart = false;
  /** "Continue" from this second: the āyāt before it were counted when they were heard. */
  let goOnFrom: number | null = null;
  let unsent: { day: string; ayat: number[] } = { day: '', ayat: [] };

  const session = new QuranSessionRecorder('listen', deps.today(), deps.newId);
  const ownSessions = new Set([session.sessionId]);
  let day = { is: session.sessionDay, at: deps.now() };
  let todaySec = 0;
  let savedText = '';
  let savedAt = deps.now();
  let placedAt = 0;

  let sound: OpenedSound | null = null;
  let times: Recitation['ayat'] = [];
  let stretches: ReturnType<typeof ayahStretches> = [];
  let speed = deps.speed();
  let wasPlaying = false;
  /** Each opening of a file has its number: an answer for an older one is dropped. */
  let turn = 0;

  const counts = () => deps.owner !== null && deps.account() === deps.owner;
  const total = () => getSurah(state.surah)?.ayahs ?? 0;

  function sendAyat(): void {
    const { day: on, ayat } = unsent;
    if (!ayat.length) return;
    unsent = { day: '', ayat: [] };
    if (!counts()) return;
    deps.readAyat({ surah: state.surah, track: 'listen', ayat }, on);
    deps.onSent(ayat.length);
  }

  function save(body: QuranSessionBody | null): void {
    savedAt = deps.now();
    if (!body || !counts()) return;
    const text = JSON.stringify(body);
    if (text === savedText) return;
    savedText = text;
    deps.saveSession(body);
  }

  function addTime(sec: number, until: number): void {
    const now = deps.now();
    if (now - day.at > DAY_CHECK_MS) day = { is: deps.today(), at: now };
    if (day.is !== session.sessionDay) todaySec = 0;
    const { rolled, finished } = session.rollover(until - sec * 1000, day.is);
    if (rolled) {
      save(finished);
      ownSessions.add(session.sessionId);
    }
    session.addTime({ surah: state.surah, sec, until });
    todaySec += sec;
  }

  /** Takes in what was heard up to this place. */
  function takeIn(at: number): void {
    const { sec, until } = meter.advance(at, deps.now(), fromStart, speed);
    if (sec <= 0) return;
    if (fromStart) taken.clear();
    fromStart = false;
    if (counts()) addTime(sec, until);
    const fresh = meter.ayatHeard(stretches).filter((n) => !taken.has(n));
    if (!fresh.length) return;
    fresh.forEach((n) => taken.add(n));
    if (!counts()) return;
    session.addAyat(state.surah, fresh);
    if (!deps.countsAsAyat()) return;
    // Heard before the day changed: it stays on its day.
    if (unsent.ayat.length && unsent.day !== day.is) sendAyat();
    unsent = { day: day.is, ayat: [...unsent.ayat, ...fresh] };
    if (unsent.ayat.length >= BATCH) sendAyat();
  }

  function savePlace(force: boolean): void {
    const now = deps.now();
    if (!sound || (!force && now - placedAt < PLACE_MS)) return;
    // The account has left: its place must not stay behind for the next person.
    if (deps.account() !== deps.owner) return;
    placedAt = now;
    deps.place.save(state.surah, state.reciter, state.at, now);
  }

  function newListening(): void {
    meter.reset();
    taken.clear();
    fromStart = false;
    goOnFrom = null;
  }

  function close(): void {
    turn++;
    wasPlaying = false;
    sound?.close();
    sound = null;
  }

  function onEnded(duration: number): void {
    takeIn(duration);
    sendAyat();
    save(session.body());
    if (counts() && duration > 0 && meter.heardSec() >= duration * WHOLE) {
      deps.readAyat(
        { surah: state.surah, track: 'listen', ayat: [], completedSurah: true },
        day.is
      );
    }
    newListening();
    deps.place.clear(state.surah);
    close();
    set({ phase: 'idle', at: 0, todaySec: Math.floor(todaySec) });
  }

  function onSound(s: Sound): void {
    if (s.duration > 0 && s.duration !== state.duration) {
      stretches = ayahStretches(s.duration, total(), times);
      set({ duration: s.duration });
    }
    if (goOnFrom !== null && stretches.length) {
      meter.continueFrom(Math.min(s.duration, goOnFrom), stretches).forEach((n) => taken.add(n));
      goOnFrom = null;
    }
    if (s.ended) return onEnded(s.duration || state.duration);
    // It starts, also from the lock screen or after waiting for the connection: what lies before was not listening.
    if (s.playing && !wasPlaying) meter.markAt(s.at, deps.now());
    else if (wasPlaying) takeIn(s.at);
    const stopped = wasPlaying && !s.playing && !s.buffering;
    wasPlaying = s.playing;
    // Before it plays for the first time it is still loading, not paused.
    const still = state.phase === 'loading' && !stopped ? 'loading' : 'paused';
    const phase = s.playing ? 'playing' : s.buffering ? 'loading' : still;
    set({ phase, at: s.at, todaySec: Math.floor(todaySec) });
    if (s.playing || stopped) savePlace(stopped);
    if (stopped) {
      sendAyat();
      save(session.body());
    } else if (deps.now() - savedAt > SAVE_MS) {
      save(session.body());
    }
  }

  function failed(): void {
    close();
    sendAyat();
    save(session.body());
    set({ phase: 'failed' });
  }

  async function open(from: number): Promise<void> {
    close();
    const mine = turn;
    const { surah, reciter } = state;
    set({ phase: 'loading', at: from, offer: null });
    try {
      const recitation = await deps.recitation(reciter, surah);
      if (mine !== turn) return;
      times = recitation.ayat;
      speed = deps.speed();
      const opened = await deps.open({
        url: recitation.url,
        ...deps.names(surah, reciter),
        from,
        speed,
        onSound: (s) => {
          if (mine === turn) onSound(s);
        },
        onFailed: () => {
          if (mine === turn) failed();
        },
      });
      // Left, or another surah was chosen, while it was opening.
      if (mine !== turn) opened.close();
      else sound = opened;
    } catch {
      if (mine === turn) failed();
    }
  }

  function flush(): void {
    sendAyat();
    savePlace(true);
    save(session.body());
  }

  /** Another recording: what was heard of this one is sent, and its place kept. */
  function change(next: { surah: number; reciter: ReciterId }): void {
    if (next.surah === state.surah && next.reciter === state.reciter) return;
    flush();
    close();
    const heard = next.surah === state.surah ? [...taken] : [];
    newListening();
    // The same surah by another reciter: what was heard of it is not counted again (web).
    heard.forEach((n) => taken.add(n));
    stretches = [];
    times = [];
    const offer = deps.place.get(next.surah, next.reciter);
    set({ ...next, phase: 'idle', at: 0, duration: 0, offer });
  }

  return {
    get: () => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isOwnSession: (id: string) => ownSessions.has(id),

    toggle(): void {
      if (state.phase === 'playing') return sound?.pause();
      if (state.phase === 'loading') {
        // Not wanted any more: it is opened again from here.
        flush();
        close();
        return set({ phase: 'paused' });
      }
      if (sound) return sound.play();
      void open(state.at);
    },

    /** From a little before the saved second. */
    continueListening(): void {
      if (state.offer === null) return;
      goOnFrom = state.offer;
      void open(Math.max(0, state.offer - REWIND_SEC));
    },
    /** Forgets the place; the surah waits at its start. */
    startOver(): void {
      deps.place.clear(state.surah);
      set({ offer: null });
    },
    /** Closed with the back button: the saved place stays until something else is heard. */
    closeOffer: () => set({ offer: null }),

    seek(sec: number): void {
      if (!(state.duration > 0)) return;
      const to = Math.min(state.duration, Math.max(0, sec));
      // The jump is not listening.
      meter.markAt(to, deps.now());
      fromStart = to < LISTEN_RESUME_MIN_SEC;
      if (fromStart) deps.place.clear(state.surah);
      sound?.seek(to);
      set({ at: to });
    },

    setSurah: (surah: number) => change({ surah, reciter: state.reciter }),
    setReciter: (reciter: ReciterId) => change({ surah: state.surah, reciter }),
    /** At once in what is playing. */
    setSpeed(next: number): void {
      speed = next;
      sound?.setSpeed(next);
    },

    /** The app goes to the back, where the phone may close it: send what was heard first. */
    flush,
    /** Leaving the page stops the recitation (web). */
    leave(): void {
      flush();
      close();
      set({ phase: 'idle' });
    },
  };
}

export type Listening = ReturnType<typeof createListening>;
