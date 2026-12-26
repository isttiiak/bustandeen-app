import { SURAHS } from '@/content/quran/text';
import { ayahAt, ayahIndex, TOTAL_AYAT } from '@/features/quran/logic/ayahRanges';
import { createReadingCount } from '@/features/quran/logic/readingCount';
import { clockOf, placeAyahs } from '@/features/quran/logic/readerText';
import type { QuranSessionBody } from '@/features/quran/logic/session';
import { resumeOp, type ReadVars } from '@/features/quran/logic/writes';

// P6-07: one visit to the reader (web `useReadingLog.ts`, `useReaderNavigation.ts`, `useQuranReadingSession.ts`).

const DAY = '2026-12-25';
const NEXT = '2026-12-26';

function visit(owner: string | null = 'a') {
  const w = { today: DAY, account: owner, goals: 0 };
  const reads: (ReadVars & { day: string })[] = [];
  const sessions: QuranSessionBody[] = [];
  let id = 0;
  const count = createReadingCount({
    owner,
    account: () => w.account,
    today: () => w.today,
    now: () => Date.now(),
    newId: () => `session-${++id}`,
    readAyat: (vars, day) => void reads.push({ ...vars, day }),
    saveSession: (body) => void sessions.push(body),
    onGoal: () => void w.goals++,
  });
  const next = (surah: number, from: number, to = from) => {
    for (let ayah = from; ayah <= to; ayah++) count.pass({ surah, ayah });
  };
  const seen = (surah: number, ...ayat: number[]) =>
    count.scrolled(ayat.map((ayah) => ({ surah, ayah })));
  return { w, reads, sessions, count, next, seen };
}

beforeEach(() => jest.useFakeTimers({ now: Date.UTC(2026, 11, 25, 12) }));
afterEach(() => jest.useRealTimers());

describe('what is counted', () => {
  it('sends five at a time, and the rest on leaving; never an āyah twice', () => {
    const { count, next, reads } = visit();
    const leave = count.start();
    count.open({ surah: 2, ayah: 1 });
    next(2, 1, 7);
    next(2, 5, 7);
    expect(reads).toEqual([{ surah: 2, track: 'read', ayat: [1, 2, 3, 4, 5], day: DAY }]);
    expect(count.getStatus().pending).toBe(2);
    leave();
    expect(reads[1]).toMatchObject({ ayat: [6, 7] });
    expect(count.getStatus().pending).toBe(0);
  });

  it('a surah stepped through is credited once; after a jump over āyāt it is not', () => {
    const { count, next, reads } = visit();
    count.open({ surah: 112, ayah: 1 });
    next(112, 1, 3);
    count.finish(112);
    count.open({ surah: 112, ayah: 1 });
    count.jump({ surah: 112, ayah: 4 });
    count.finish(112);
    expect(reads.map((r) => [r.ayat, r.completedSurah])).toEqual([
      [[1, 2, 3, 4], true],
      [[4], undefined],
    ]);
  });

  it('scrolled to its end with nothing left out it is credited then, and not again by Next', () => {
    const { count, seen, reads } = visit();
    count.open({ surah: 112, ayah: 1 });
    expect(seen(112, 1, 2, 4)).toEqual([]);
    expect(seen(112, 3)).toEqual([112]);
    expect(count.getRead().whole.has(112)).toBe(true);
    count.finish(112);
    expect(reads).toEqual([
      { surah: 112, track: 'read', ayat: [1, 2, 4, 3], completedSurah: true, day: DAY },
    ]);
  });

  it('the same surah again is another reading, also by jumping to its start', () => {
    const { count, next, reads } = visit();
    count.open({ surah: 112, ayah: 1 });
    next(112, 1, 2);
    count.jump({ surah: 112, ayah: 1 });
    next(112, 1, 2);
    count.flushAll();
    expect(reads.map((r) => r.ayat)).toEqual([
      [1, 2],
      [1, 2],
    ]);
  });

  it('"Continue" goes on with the reading that was left', () => {
    const { count, next, reads } = visit();
    count.open({ surah: 2, ayah: 1 });
    count.resume({ surah: 2, ayah: 8 }, [1, 11]);
    next(2, 8, 12);
    count.flushAll();
    expect(reads[0]).toMatchObject({ ayat: [11, 12] });
    expect(count.reach(2)).toEqual([1, 13]);
  });

  it('what was read before the day changed stays on its day', () => {
    const { w, count, next, reads } = visit();
    next(2, 1, 2);
    w.today = NEXT;
    next(2, 3);
    count.flushAll();
    expect(reads.map((r) => [r.day, r.ayat])).toEqual([
      [DAY, [1, 2]],
      [NEXT, [3]],
    ]);
  });

  it('tells once when the goal is reached', () => {
    const { w, count, next } = visit();
    count.setNumbers({ ayat: 3, goal: 5 });
    next(2, 1);
    expect(w.goals).toBe(0);
    next(2, 2, 4);
    expect(w.goals).toBe(1);
    count.setNumbers({ ayat: 0, goal: 0 });
    next(2, 5, 6);
    expect(w.goals).toBe(1);
  });

  it('a guest’s reading shows as read and is sent nowhere; nor is it to another account', () => {
    const guest = visit(null);
    const stop = guest.count.start();
    guest.count.look({ surah: 112, ayah: 1 }, 4);
    guest.next(112, 1, 3);
    guest.count.finish(112);
    jest.advanceTimersByTime(25_000);
    stop();
    expect([guest.reads, guest.sessions, guest.count.getStatus().pending]).toEqual([[], [], 0]);
    expect(guest.count.getRead().ayat.size).toBe(4);

    const a = visit('a');
    const leave = a.count.start();
    a.count.look({ surah: 2, ayah: 1 }, 4);
    a.next(2, 1, 3);
    jest.advanceTimersByTime(10_000);
    a.w.account = 'b';
    leave();
    expect([a.reads, a.sessions]).toEqual([[], []]);
  });
});

describe('the time', () => {
  it('runs while someone reads, stands still when nobody does, and goes on at a touch', () => {
    const { count, sessions } = visit();
    const leave = count.start();
    count.look({ surah: 2, ayah: 1 }, 4); // a short āyah: a minute
    jest.advanceTimersByTime(90_000);
    expect(count.getStatus()).toMatchObject({ activeSec: 60, paused: true });
    count.touch();
    jest.advanceTimersByTime(10_000);
    expect(count.getStatus()).toMatchObject({ activeSec: 70, paused: false });
    leave();
    expect(new Set(sessions.map((s) => s.clientSessionId)).size).toBe(1);
    expect(sessions[sessions.length - 1]).toMatchObject({
      date: DAY,
      activeDurationSec: 70,
      source: 'read',
      mode: 'free',
      parts: [{ surah: 2, sec: 70, ayat: 0, from: 1, to: 1 }],
    });
  });

  it('a page full of words may be read for longer', () => {
    const { count } = visit();
    count.start();
    count.look({ surah: 2, ayah: 1 }, 4);
    count.setWordsShown(90);
    jest.advanceTimersByTime(320_000);
    expect(count.getStatus().activeSec).toBe(300);
  });

  it('is saved, with the āyāt, when the app goes to the back, and does not run there', () => {
    const { count, next, reads, sessions } = visit();
    count.start();
    count.look({ surah: 2, ayah: 1 }, 4);
    next(2, 1, 2);
    jest.advanceTimersByTime(8000);
    count.setInFront(false);
    expect(reads).toHaveLength(1);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ activeDurationSec: 8, ayahCount: 2 });
    jest.advanceTimersByTime(30_000);
    expect(sessions).toHaveLength(1);
    expect(count.getStatus().activeSec).toBe(8);
  });

  it('a new day is a new session', () => {
    const { w, count, sessions } = visit();
    const leave = count.start();
    count.look({ surah: 2, ayah: 282 }, 128);
    jest.advanceTimersByTime(30_000);
    w.today = NEXT;
    jest.advanceTimersByTime(40_000);
    leave();
    const last = sessions[sessions.length - 1]!;
    expect(last.date).toBe(NEXT);
    expect(count.getStatus().activeSec).toBe(last.activeDurationSec);
    expect(sessions.filter((s) => s.date === DAY).length).toBeGreaterThan(0);
  });
});

describe('helpers', () => {
  it('knows every āyah by its number across the mushaf', () => {
    let i = 0;
    for (const { number, ayahs } of SURAHS) {
      for (const ayah of [1, ayahs]) {
        expect(ayahAt(ayahIndex(number, ayah))).toEqual({ surah: number, ayah });
      }
      i += ayahs;
    }
    expect(i).toBe(TOTAL_AYAT);
  });

  it('knows where each āyah of a Page row begins and ends', () => {
    const lines = [5, 6, 4, 6].map((n, i) => ({ text: 'x'.repeat(n), y: i * 50, height: 50 }));
    // Three āyāt of 7, 5 and 9 characters with their numbers and spaces.
    expect(placeAyahs(['aaaa', 'bb', 'cccccc'], 10, lines)).toEqual([
      { ayah: 10, top: 0, bottom: 100 },
      { ayah: 11, top: 50, bottom: 100 },
      { ayah: 12, top: 100, bottom: 200 },
    ]);
    expect(placeAyahs(['aaaa'], 1, lines)).toBeNull();
  });

  it('writes time as the website does', () => {
    expect([0, 65, 3729].map(clockOf)).toEqual(['0:00', '1:05', '1:02:09']);
  });

  it('never sends a stretch the server refuses: al-Baqarah read to its end', () => {
    const clock = { today: DAY, timezoneOffset: 360 };
    expect(resumeOp('a', { surah: 2, ayah: 286, reach: [280, 287] }, clock).body).toMatchObject({
      reach: [280, 286],
    });
  });
});

describe('a note', () => {
  it('its time is the note’s, thinking included, and its text is nowhere in the session', () => {
    const { count, sessions } = visit();
    count.look({ surah: 2, ayah: 1 }, 5);
    const leave = count.start();
    jest.advanceTimersByTime(20_000);
    count.write({ surah: 2, ayah: 3 });
    // Longer than an open āyah of five words would count.
    jest.advanceTimersByTime(100_000);
    count.write(null);
    leave();
    expect(sessions.at(-1)).toMatchObject({
      activeDurationSec: 120,
      notesSec: 100,
      notes: [{ surah: 2, ayah: 3, sec: 100 }],
    });
    expect(Object.keys(sessions.at(-1)!.notes[0]!).sort()).toEqual(['ayah', 'sec', 'surah']);
  });

  it('outside the reader only writing counts, and three minutes without a key is away', () => {
    const { count, sessions } = visit();
    const leave = count.start();
    jest.advanceTimersByTime(30_000);
    count.write({ surah: 112, ayah: 1 });
    jest.advanceTimersByTime(600_000);
    count.write(null);
    leave();
    expect(sessions.at(-1)).toMatchObject({ activeDurationSec: 180, notesSec: 180 });
  });
});

describe('tafsir', () => {
  it('its time is its own, for as long as its length needs, and part of the whole', () => {
    const { count, sessions } = visit();
    count.look({ surah: 2, ayah: 1 }, 5);
    const leave = count.start();
    jest.advanceTimersByTime(20_000);
    // On its way: the āyah's time, not the tafsir's.
    count.study({ surah: 2, ayah: 3 });
    jest.advanceTimersByTime(10_000);
    count.study({ surah: 2, ayah: 3, text: { edition: 169, chars: 3000 } });
    // An open āyah of five words would count one minute; 3,000 characters may take six.
    jest.advanceTimersByTime(300_000);
    count.study(null);
    jest.advanceTimersByTime(10_000);
    leave();
    expect(sessions.at(-1)).toMatchObject({
      activeDurationSec: 340,
      tafsirSec: 300,
      tafsir: [{ surah: 2, ayah: 3, edition: 169, sec: 300 }],
      ayahCount: 0,
    });
  });

  it('left open with nobody there, the clock stands still; a touch or scrolling starts it again', () => {
    const { count } = visit();
    count.start();
    count.study({ surah: 2, ayah: 3, text: { edition: 169, chars: 100 } });
    jest.advanceTimersByTime(600_000);
    expect(count.getStatus()).toMatchObject({ activeSec: 120, paused: true });
    count.touch();
    jest.advanceTimersByTime(5_000);
    expect(count.getStatus()).toMatchObject({ activeSec: 125, paused: false });
  });
});

describe('an āyah recited (web `useQuranReadingSession`)', () => {
  /** The player tells where it is every `ms`; the app's own clock is not started: the phone is locked. */
  const plays = (count: ReturnType<typeof visit>['count'], sec: number, ms = 500) => {
    for (let t = 0; t < sec * 1000; t += ms) {
      jest.advanceTimersByTime(ms);
      count.recited(true);
    }
  };
  const seconds = (s: QuranSessionBody[]) => s[s.length - 1]?.activeDurationSec ?? 0;

  it('ten minutes with the phone locked are ten minutes, and each āyah is sent at once', () => {
    const { count, next, reads, sessions } = visit();
    count.look({ surah: 67, ayah: 1 }, 10);
    count.recited(true);
    count.setInFront(false);
    plays(count, 600);
    next(67, 1);
    expect(reads.map((r) => r.ayat)).toEqual([[1]]);
    count.recited(false);
    count.setInFront(true);
    count.setInFront(false);
    expect(Math.round(seconds(sessions))).toBeGreaterThanOrEqual(598);
    expect(Math.round(seconds(sessions))).toBeLessThanOrEqual(601);
  });

  it('a pause is not time with it, however long the phone lay there', () => {
    const { count, sessions } = visit();
    count.look({ surah: 67, ayah: 1 }, 10);
    count.setInFront(false);
    count.recited(true);
    plays(count, 30);
    count.recited(false);
    jest.advanceTimersByTime(3_600_000);
    count.recited(true);
    plays(count, 30);
    count.recited(false);
    count.setInFront(true);
    count.setInFront(false);
    // An hour apart: two sessions of half a minute.
    const last = new Map(sessions.map((s) => [s.clientSessionId, s.activeDurationSec]));
    expect(last.size).toBe(2);
    for (const sec of last.values()) {
      expect(sec).toBeGreaterThanOrEqual(28);
      expect(sec).toBeLessThanOrEqual(33);
    }
  });
});
