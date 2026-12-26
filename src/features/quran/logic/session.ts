// Port of web `utils/quranSession.ts`, unchanged. Tafsir and notes are filled from P6-09 and P6-12 on.

/**
 * One Quran session as it is being read or heard: how long, which surahs and
 * āyāt, the tafsir that was opened and the time spent on personal notes (never
 * their text). Only totals per surah, per tafsir and per note,
 * never a trail of taps. The server stores it as is, or only its time when the
 * person turned session details off (Quran settings).
 */

export type QuranSessionMode = 'khatam' | 'free' | 'single' | 'bundle';

export interface QuranSessionPart {
  surah: number;
  /** Active seconds, tafsir included */
  sec: number;
  /** Āyāt read or heard */
  ayat: number;
  /** First and last āyah reached */
  from?: number;
  to?: number;
}

export interface QuranSessionTafsir {
  surah: number;
  ayah: number;
  edition: number;
  sec: number;
}

/** Time spent writing the personal note on one āyah. */
export interface QuranSessionNote {
  surah: number;
  ayah: number;
  sec: number;
}

export interface QuranSessionBody {
  clientSessionId: string;
  date: string;
  startedAt: string;
  endedAt: string;
  activeDurationSec: number;
  tafsirSec: number;
  ayahCount: number;
  pagesRead: number;
  surahs: number[];
  source: 'read' | 'listen';
  mode?: QuranSessionMode;
  parts: QuranSessionPart[];
  tafsir: QuranSessionTafsir[];
  notesSec: number;
  notes: QuranSessionNote[];
}

/** Away this long, the next reading is a session of its own, not one that says
 * "7:06 to 10:30". */
const NEW_SESSION_GAP_MS = 30 * 60_000;
/** The server takes up to six hours in one session. */
const MAX_SESSION_SEC = 5 * 3600;
/** Shorter than this is a page opened in passing. */
const MIN_SAVE_SEC = 5;
/** Tafsir on screen for less was scrolled past, not opened to be read. */
const MIN_TAFSIR_SEC = 5;
const MAX_TAFSIR = 200;
/** Writing stops for thinking: this long without a key is still writing. */
const WRITING_STILL_MS = 180_000;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * How long the reader may sit still before we take them to be away. It follows
 * what is on the screen: an āyah of five words left open counts a minute, not
 * two, while Āyat ad-Dayn or a page of tafsir gets the time it needs. Touching,
 * scrolling or the recitation playing starts it again.
 */
export function stillnessAllowedMs(
  on: { words: number } | { tafsirChars: number } | { writing: true }
): number {
  if ('writing' in on) return WRITING_STILL_MS;
  const sec =
    'words' in on ? clamp(30 + on.words * 3, 60, 300) : clamp(60 + on.tafsirChars / 10, 120, 420);
  return sec * 1000;
}

interface Heard {
  surah: number;
  /** Seconds to add */
  sec: number;
  /** When the last of those seconds was (ms) */
  until: number;
  /** The āyah on screen */
  ayah?: number;
  /** Set while its tafsir is open and readable */
  tafsirEdition?: number;
  /** The person's note on this āyah is open */
  note?: boolean;
}

export class QuranSessionRecorder {
  private id = '';
  private startedAt = 0;
  private lastAt = 0;
  private sec = 0;
  private parts = new Map<
    number,
    { sec: number; ayat: number; read: [number, number] | null; seen: [number, number] | null }
  >();
  private tafsir = new Map<string, QuranSessionTafsir>();
  private notes = new Map<string, QuranSessionNote>();

  constructor(
    private readonly source: 'read' | 'listen',
    private day: string,
    private readonly newId: () => string
  ) {
    this.reset(day);
  }

  mode: QuranSessionMode | undefined;

  private reset(day: string): void {
    this.day = day;
    this.id = this.newId();
    this.sec = 0;
    this.parts = new Map();
    this.tafsir = new Map();
    this.notes = new Map();
  }

  get sessionId(): string {
    return this.id;
  }

  /** The day this session belongs to. */
  get sessionDay(): string {
    return this.day;
  }

  /**
   * Must time added now start a new session: after a long break, on a new day,
   * or past the longest one? Returns the finished session to save, if it was
   * long enough, and starts afresh.
   */
  rollover(startMs: number, day: string): { rolled: boolean; finished: QuranSessionBody | null } {
    const due =
      day !== this.day ||
      (this.sec > 0 && (startMs - this.lastAt > NEW_SESSION_GAP_MS || this.sec >= MAX_SESSION_SEC));
    if (!due) return { rolled: false, finished: null };
    const finished = this.restart();
    this.day = day;
    return { rolled: true, finished };
  }

  /** Ends this session now. Returns it if it is long enough to save. */
  restart(): QuranSessionBody | null {
    const finished = this.body();
    this.reset(this.day);
    return finished;
  }

  private part(surah: number) {
    let p = this.parts.get(surah);
    if (!p) this.parts.set(surah, (p = { sec: 0, ayat: 0, read: null, seen: null }));
    return p;
  }

  addTime({ surah, sec, until, ayah, tafsirEdition, note }: Heard): void {
    if (!(sec > 0)) return;
    // The session starts when time first counts, not when the page opened.
    if (this.sec === 0) this.startedAt = until - sec * 1000;
    this.sec += sec;
    this.lastAt = Math.max(until, this.startedAt);
    const p = this.part(surah);
    p.sec += sec;
    if (ayah) p.seen = widen(p.seen, ayah);
    if (ayah && note) {
      // The note covers the tafsir it was opened over.
      const key = `${surah}:${ayah}`;
      const n = this.notes.get(key);
      if (n) n.sec += sec;
      else this.notes.set(key, { surah, ayah, sec });
    } else if (ayah && tafsirEdition) {
      const key = `${surah}:${ayah}:${tafsirEdition}`;
      const t = this.tafsir.get(key);
      if (t) t.sec += sec;
      else this.tafsir.set(key, { surah, ayah, edition: tafsirEdition, sec });
    }
  }

  addAyat(surah: number, ayat: readonly number[]): void {
    if (!ayat.length) return;
    const p = this.part(surah);
    p.ayat += ayat.length;
    for (const a of ayat) p.read = widen(p.read, a);
  }

  /** What to save, or null while there is too little to keep. */
  body(): QuranSessionBody | null {
    const total = Math.floor(this.sec);
    if (total < MIN_SAVE_SEC) return null;
    const parts = [...this.parts].map(([surah, p]): QuranSessionPart => {
      const range = p.read ?? p.seen;
      return {
        surah,
        sec: Math.round(p.sec),
        ayat: p.ayat,
        ...(range ? { from: range[0], to: range[1] } : {}),
      };
    });
    const opened = [...this.tafsir.values()];
    const written = [...this.notes.values()];
    const tafsirSec = Math.min(total, Math.round(sumSec(opened)));
    return {
      clientSessionId: this.id,
      date: this.day,
      startedAt: new Date(this.startedAt).toISOString(),
      // Rounded up, so it is never shorter than the whole seconds counted
      endedAt: new Date(Math.ceil(this.lastAt)).toISOString(),
      activeDurationSec: total,
      tafsirSec,
      ayahCount: parts.reduce((sum, p) => sum + p.ayat, 0),
      pagesRead: 0,
      surahs: parts.map((p) => p.surah).slice(0, 50),
      source: this.source,
      ...(this.mode ? { mode: this.mode } : {}),
      parts,
      tafsir: opened
        .filter((t) => t.sec >= MIN_TAFSIR_SEC)
        .slice(0, MAX_TAFSIR)
        .map((t) => ({ ...t, sec: Math.round(t.sec) })),
      notesSec: Math.min(total - tafsirSec, Math.round(sumSec(written))),
      // As with the tafsir: opened and closed at once is not writing
      notes: written
        .filter((n) => n.sec >= MIN_TAFSIR_SEC)
        .slice(0, MAX_TAFSIR)
        .map((n) => ({ ...n, sec: Math.round(n.sec) })),
    };
  }
}

/** What is kept with "Keep session details" off: the time and the number of āyāt, as on the server (`saveReadingSession`). */
export const withoutDetails = (body: QuranSessionBody): QuranSessionBody => ({
  ...body,
  surahs: [],
  parts: [],
  tafsir: [],
  notes: [],
});

const sumSec = (rows: readonly { sec: number }[]) => rows.reduce((sum, r) => sum + r.sec, 0);

function widen(range: [number, number] | null, ayah: number): [number, number] {
  return range ? [Math.min(range[0], ayah), Math.max(range[1], ayah)] : [ayah, ayah];
}
