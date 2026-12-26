import { getSurah, type AyahSpot } from '@/content/quran/text';

import { advanceKhatam, ayahIndex } from './ayahRanges';
import { QuranSessionRecorder, stillnessAllowedMs, type QuranSessionBody } from './session';
import { SurahReading, type ReadingReach } from './surahReading';
import type { ReadVars } from './writes';

// One visit to the reader: which āyāt were read, and for how long (web `useReadingLog`, `useReaderNavigation`,
// `useQuranReadingSession`). It belongs to one account; a guest's reading shows as read and is sent nowhere.

/** Āyāt are sent this many at a time, and on leaving (web). */
const BATCH = 5;
const TICK_MS = 1000;
/** A tick that comes later than this means the phone slept: only this much of it counts (web). */
const MAX_TICK_SEC = 2;
/** While an āyah is recited, a phone that is locked only tells it less often (web). */
const MAX_RECITED_SEC = 60;
const SAVE_MS = 20_000;
/** Working out the day reads the place's prayer times: not on every tick (web). */
const DAY_CHECK_MS = 20_000;

export interface ReadingCountDeps {
  /** Reading on in the khatam: counted on its own track, and nothing behind its place is new. */
  khatam?: boolean;
  /** The account this visit is counted for; null for a guest. */
  owner: string | null;
  /** The account signed in now: what was read is never sent to another one. */
  account: () => string | null;
  /** The counter day (CLAUDE.md rule 5). */
  today: () => string;
  now: () => number;
  newId: () => string;
  readAyat: (vars: ReadVars, day: string) => void;
  saveSession: (body: QuranSessionBody) => void;
  /** The day's goal has just been reached. */
  onGoal: () => void;
}

/** The account's numbers, as they stand while reading. */
export interface CountNumbers {
  ayat: number;
  goal: number;
  /** The khatam's place, and what was read ahead of it (`QuranSummary`). */
  khatam?: { currentAyah: number; ahead: readonly number[] };
}

/** An āyah whose tafsir is open. */
export interface Studied extends AyahSpot {
  text?: { edition: number; chars: number };
}

export interface ReadingStatus {
  /** Read and counted, but not yet in the account's numbers. */
  pending: number;
  /** Active seconds of this visit that belong to today. */
  activeSec: number;
  /** Nobody seems to be reading: the clock stands still. */
  paused: boolean;
}

export interface ReadSoFar {
  /** Every āyah counted in this visit, by its number across the mushaf (`ayahIndex`). */
  ayat: ReadonlySet<number>;
  /** Surahs read to their end with nothing left out. */
  whole: ReadonlySet<number>;
}

const lastIdx = (surah: number) => (getSurah(surah)?.ayahs ?? 0) - 1;

export function createReadingCount(deps: ReadingCountDeps) {
  const readings = new Map<number, SurahReading>();
  /** Read but not yet sent, by surah, with the day it was read on. */
  const unsent = new Map<number, { day: string; ayat: number[] }>();
  /** Jumped forward over āyāt: reaching the end is then not the whole surah. */
  let skipped = false;
  let numbers: CountNumbers | null = null;
  const track = deps.khatam ? ('khatam' as const) : ('read' as const);
  /** Khatam: every āyah counted in this visit, by its number across the mushaf, and whether they brought it to its end. */
  const inKhatam: number[] = [];
  let khatamDone = false;

  const session = new QuranSessionRecorder('read', deps.today(), deps.newId);
  session.mode = deps.khatam ? 'khatam' : 'free';
  let day = { is: session.sessionDay, at: deps.now() };
  let todaySec = 0;
  let screen: (AyahSpot & { words: number }) | null = null;
  /** The person's note on this āyah is open. */
  let writing: AyahSpot | null = null;
  /** The tafsir sheet is open on this āyah; with the text it shows, once there is one. */
  let studying: Studied | null = null;
  let wordsShown = 0;
  let touchedAt = deps.now();
  let tickedAt = deps.now();
  let inFront = true;
  /** When the recitation last said that it plays; null while none does. */
  let recitedAt: number | null = null;
  let savedAt = deps.now();
  let saved = '';

  let status: ReadingStatus = { pending: 0, activeSec: 0, paused: false };
  let soFar: ReadSoFar = { ayat: new Set(), whole: new Set() };
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());

  const setStatus = (next: Partial<ReadingStatus>) => {
    const s = { ...status, ...next };
    if (
      s.pending === status.pending &&
      s.activeSec === status.activeSec &&
      s.paused === status.paused
    ) {
      return;
    }
    status = s;
    tell();
  };
  const showRead = () => {
    const ayat = new Set<number>();
    const whole = new Set<number>();
    for (const [surah, r] of readings) {
      const last = lastIdx(surah);
      for (let i = 0; i <= last; i++) if (r.has(i)) ayat.add(ayahIndex(surah, i + 1));
      if (r.isWhole(last)) whole.add(surah);
    }
    soFar = { ayat, whole };
    tell();
  };

  const counts = () => deps.owner !== null && deps.account() === deps.owner;
  const of = (surah: number): SurahReading => {
    let r = readings.get(surah);
    if (!r) readings.set(surah, (r = new SurahReading()));
    return r;
  };

  function flush(surah: number, whole = false): void {
    // The khatam is a journey of its own: its surahs never count as "read to the end" (web, and the server).
    const completedSurah = whole && !deps.khatam;
    const waiting = unsent.get(surah);
    if (!waiting && !completedSurah) return;
    unsent.delete(surah);
    const ayat = waiting?.ayat ?? [];
    if (counts()) {
      const vars = {
        surah,
        track,
        ayat,
        ...(completedSurah && { completedSurah }),
      };
      deps.readAyat(vars, waiting?.day ?? deps.today());
    }
    // After it is queued, where it is counted from then on: the number shown never steps back.
    setStatus({ pending: status.pending - ayat.length });
  }
  const flushAll = () => [...unsent.keys()].forEach((surah) => flush(surah));

  /** An āyah that is new reading. */
  function log(surah: number, idx: number): void {
    if (!counts()) return;
    if (deps.khatam) {
      const index = ayahIndex(surah, idx + 1);
      const at = numbers?.khatam;
      if (at && index < at.currentAyah) return;
      inKhatam.push(index);
      khatamDone ||= !!at && advanceKhatam(at.currentAyah, at.ahead, inKhatam).completed;
    }
    const today = deps.today();
    // Read before the day changed: it stays on its day.
    if ([...unsent.values()].some((u) => u.day !== today)) flushAll();
    const waiting = unsent.get(surah) ?? { day: today, ayat: [] };
    waiting.ayat.push(idx + 1);
    unsent.set(surah, waiting);
    session.addAyat(surah, [idx + 1]);
    if (numbers) {
      const before = numbers.ayat + status.pending;
      if (before < numbers.goal && before + 1 >= numbers.goal) deps.onGoal();
    }
    setStatus({ pending: status.pending + 1 });
    // Recited at the back, where the phone may close the app at any moment: nothing waits there.
    if (waiting.ayat.length >= BATCH || (recitedAt !== null && !inFront)) flush(surah);
  }

  function save(body: QuranSessionBody | null): void {
    savedAt = deps.now();
    if (!body || !counts()) return;
    const text = JSON.stringify(body);
    if (text === saved) return;
    saved = text;
    deps.saveSession(body);
  }

  function tick(goesOn = false): void {
    const now = deps.now();
    const sec = Math.min((now - tickedAt) / 1000, goesOn ? MAX_RECITED_SEC : MAX_TICK_SEC);
    tickedAt = now;
    const on = writing ?? studying ?? screen;
    const tafsir = writing ? undefined : studying?.text;
    const still = stillnessAllowedMs(
      writing
        ? { writing: true }
        : tafsir
          ? { tafsirChars: tafsir.chars }
          : { words: wordsShown || (screen?.words ?? 0) }
    );
    // Listening to it is time with the Quran, also with the phone locked (web).
    const active = on !== null && (recitedAt !== null || (inFront && now - touchedAt <= still));
    if (!active || !on || !(sec > 0)) return setStatus({ paused: !active });
    if (now - day.at > DAY_CHECK_MS) day = { is: deps.today(), at: now };
    if (day.is !== session.sessionDay) todaySec = 0;
    save(session.rollover(now - sec * 1000, day.is).finished);
    session.addTime({
      surah: on.surah,
      ayah: on.ayah,
      sec,
      until: now,
      note: writing !== null,
      tafsirEdition: tafsir?.edition,
    });
    todaySec += sec;
    setStatus({ activeSec: Math.floor(todaySec), paused: false });
  }

  return {
    /** A surah opened at this āyah: a new reading of it. */
    open({ surah, ayah }: AyahSpot): void {
      flushAll();
      skipped = false;
      of(surah).restart(ayah - 1);
      showRead();
    },

    /** "Continue": the reading that was left here goes on. */
    resume({ surah, ayah }: AyahSpot, reach?: readonly number[]): void {
      of(surah).resume(ayah - 1, reach);
      showRead();
    },

    /** An āyah chosen by its number. The first one starts the surah again. */
    jump({ surah, ayah }: AyahSpot): void {
      // From the start again is a new reading: the server counts an āyah once in what is sent together.
      if (ayah === 1) flush(surah);
      const skips = of(surah).jump(ayah - 1);
      skipped = ayah > 1 && (skips || skipped);
      showRead();
    },

    /** Going on past an āyah reads it. */
    pass({ surah, ayah }: AyahSpot): void {
      if (of(surah).pass(ayah - 1)) log(surah, ayah - 1);
      showRead();
    },

    /** Going on past the last āyah: the surah was read to its end. */
    finish(surah: number): void {
      const r = of(surah);
      const last = lastIdx(surah);
      // Read whole by scrolling first: that was credited already.
      const credited = r.isWhole(last);
      if (r.pass(last)) log(surah, last);
      flush(surah, !skipped && !credited);
      showRead();
    },

    /** Āyāt read by scrolling. Returns the surahs that are whole now. */
    scrolled(spots: readonly AyahSpot[]): number[] {
      if (!spots.length) return [];
      const done: number[] = [];
      for (const surah of new Set(spots.map((s) => s.surah))) {
        const r = of(surah);
        const last = lastIdx(surah);
        const before = r.isWhole(last);
        for (const s of spots) {
          if (s.surah === surah && r.read(s.ayah - 1)) log(surah, s.ayah - 1);
        }
        if (before || !r.isWhole(last)) continue;
        flush(surah, true);
        done.push(surah);
      }
      showRead();
      return done;
    },

    isWhole: (surah: number): boolean => of(surah).isWhole(lastIdx(surah)),
    /** This visit read the last āyah the khatam was waiting for. */
    isKhatamDone: (): boolean => khatamDone,
    reach: (surah: number): ReadingReach => of(surah).reach(),

    /** The account's numbers, for the moment the goal is reached. */
    setNumbers(next: CountNumbers | null): void {
      numbers = next;
    },

    /** What is on screen. A new āyah there means someone is reading. */
    look(spot: AyahSpot, words: number): void {
      if (screen?.surah !== spot.surah || screen.ayah !== spot.ayah) touchedAt = deps.now();
      screen = { ...spot, words };
    },
    /** The note on this āyah was opened; null: closed. Its time is the note's, never its text. */
    write(spot: AyahSpot | null): void {
      writing = spot;
      touchedAt = deps.now();
    },
    /** The tafsir of this āyah was opened, or its text has come; null: closed. */
    study(on: Studied | null): void {
      studying = on;
      touchedAt = deps.now();
    },
    /** All words in sight in a scrolling view; 0 in the others. */
    setWordsShown(words: number): void {
      wordsShown = words;
    },
    /** A touch, or the page moving. */
    touch(): void {
      touchedAt = deps.now();
    },

    /** The recitation's own clock, many times a second: the app's stands still while the phone is locked. */
    recited(playing: boolean): void {
      const now = deps.now();
      const goesOn = recitedAt !== null;
      recitedAt = playing ? now : null;
      if (!playing) return;
      touchedAt = now;
      if (now - tickedAt < TICK_MS) return;
      tick(goesOn);
      if (now - savedAt > SAVE_MS) save(session.body());
    },

    /** The app has come to the front or gone to the back, where the phone may close it: send what was read first. */
    setInFront(front: boolean): void {
      if (inFront === front) return;
      inFront = front;
      if (front) return;
      flushAll();
      save(session.body());
    },
    isInFront: () => inFront,
    flushAll,

    /** The clock, for as long as the reader is open. */
    start(): () => void {
      tickedAt = deps.now();
      const ticking = setInterval(() => tick(recitedAt !== null), TICK_MS);
      const saving = setInterval(() => save(session.body()), SAVE_MS);
      return () => {
        clearInterval(ticking);
        clearInterval(saving);
        flushAll();
        save(session.body());
      };
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getStatus: () => status,
    getRead: () => soFar,
  };
}

export type ReadingCount = ReturnType<typeof createReadingCount>;
