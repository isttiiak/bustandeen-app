import { ScrollCounter, secondsToRead, type SeenAyah } from '@/features/quran/logic/scrollCounter';
import { QuranSessionRecorder, stillnessAllowedMs } from '@/features/quran/logic/session';
import { SurahReading } from '@/features/quran/logic/surahReading';

// The website's own tests of its counting rules, unchanged (web `quranTracking.test.ts`, `surahReading.scroll.test.ts`,
// `scrollCounter.test.ts`). Its khatam cases are in quran-writes-test; its listening cases come with P6-15.

describe('which āyāt are new reading', () => {
  /** Walks the reader like the Next and Previous buttons do, from āyah index `at`. */
  const walk = (reading: SurahReading, at: number, moves: string) => {
    const counted: number[] = [];
    for (const m of moves) {
      if (m === '<') at--;
      else {
        if (reading.pass(at)) counted.push(at);
        at++;
      }
    }
    return counted;
  };
  const from = (at: number) => {
    const r = new SurahReading();
    r.restart(at);
    return r;
  };

  it('stepping back for the meaning and forward again counts nothing twice or anew', () => {
    // The owner's report (2026-12-14): goal 3, one āyah read, back three, forward.
    expect(walk(from(99), 99, '>')).toEqual([99]);
    expect(walk(from(99), 99, '><<<>>>')).toEqual([99]);
    expect(walk(from(99), 99, '><<<>>>>>')).toEqual([99, 100, 101]);
    expect(walk(from(99), 99, '<<>>')).toEqual([]);
  });

  it('the same surah read three times a day counts three times', () => {
    const r = new SurahReading();
    let total = 0;
    for (let i = 0; i < 3; i++) {
      r.restart(); // opened again, or "Start over"
      total += walk(r, 0, '>>>>').length;
    }
    expect(total).toBe(12);
  });

  it('"Continue" goes on with the same reading, also after stepping back', () => {
    const first = from(0);
    walk(first, 0, '>>>>>>>>>><<<'); // ten read, left at the eighth
    expect(first.reach()).toEqual([1, 11]);
    const later = new SurahReading();
    later.resume(7, first.reach());
    expect(walk(later, 7, '>>>>>')).toEqual([10, 11]);
    // Left again before anything new: still the same reading
    const again = new SurahReading();
    again.resume(5, later.reach());
    expect(walk(again, 5, '<<>>>>>>>>>>')).toEqual([12]);
  });

  it('a place saved before this was kept goes on from the place itself', () => {
    const r = new SurahReading();
    r.resume(7, undefined);
    expect(walk(r, 7, '<<>>>')).toEqual([7]);
    r.resume(7, [1, 3]); // does not fit the place: ignored
    expect(walk(r, 7, '>')).toEqual([7]);
  });

  it('the jump menu: back is stepping back, the first āyah starts again, ahead is new', () => {
    const r = from(0);
    walk(r, 0, '>>>>>'); // 0-4
    expect(r.jump(2)).toBe(false);
    expect(walk(r, 2, '>>>>')).toEqual([5]);
    expect(r.jump(50)).toBe(true); // skipped some
    expect(walk(r, 50, '>>')).toEqual([50, 51]);
    expect(r.reach()).toEqual([51, 53]);
    r.jump(4); // back to where it was left: 4 and 5 were read, 6 was not
    expect(walk(r, 4, '>>>')).toEqual([6]);
    r.jump(0);
    expect(walk(r, 0, '>>>')).toEqual([0, 1, 2]);
  });
});

describe('a surah read by scrolling', () => {
  it('counts each āyah once, in any order', () => {
    const r = new SurahReading();
    expect([0, 1, 1, 5, 3].map((i) => r.read(i))).toEqual([true, true, false, true, true]);
    expect([r.has(5), r.has(4)]).toEqual([true, false]);
  });

  it('is whole only with no āyah left out', () => {
    const r = new SurahReading();
    [0, 1, 3].forEach((i) => r.read(i));
    expect(r.isWhole(3)).toBe(false);
    r.read(2);
    expect(r.isWhole(3)).toBe(true);
  });

  it('keeps the unbroken stretch around the place for "Continue"', () => {
    const r = new SurahReading();
    [0, 1, 2, 10, 11].forEach((i) => r.read(i));
    expect(r.reach()).toEqual([11, 13]);
    const later = new SurahReading();
    later.resume(11, r.reach());
    expect([later.has(10), later.has(11), later.has(12)]).toEqual([true, true, false]);
  });

  it('the one-āyah view goes on from it without counting anything twice', () => {
    const r = new SurahReading();
    [0, 1, 2].forEach((i) => r.read(i));
    expect([r.pass(1), r.pass(2), r.pass(3)]).toEqual([false, false, true]);
  });

  it('and the other way round', () => {
    const r = new SurahReading();
    [0, 1, 2].forEach((i) => r.pass(i));
    expect([r.read(2), r.read(3)]).toEqual([false, true]);
    expect(r.isWhole(3)).toBe(true);
  });
});

const LINE = 280;
const ayah = (i: number, bottom: number, words = 10): SeenAyah => ({ i, words, bottom });
const run = (c: ScrollCounter, sec: number, on: SeenAyah[], atEnd = false) => {
  const read: number[] = [];
  for (let s = 0; s < sec; s += 0.2) read.push(...c.tick(0.2, on, LINE, atEnd));
  return read;
};

describe('what counts as read while scrolling', () => {
  it('asks for longer on a long āyah, within limits; the Page view reads faster', () => {
    expect(secondsToRead(1, 'list')).toBe(0.8);
    expect(secondsToRead(20, 'list')).toBeCloseTo(3);
    expect(secondsToRead(20, 'page')).toBeCloseTo(2);
    expect(secondsToRead(200, 'list')).toBe(6);
  });

  it('does not count an āyah still below the reading line, however long it waits', () => {
    expect(run(new ScrollCounter('list'), 30, [ayah(0, 500)])).toEqual([]);
  });

  it('counts an āyah once its end passed the line and it was there long enough', () => {
    const c = new ScrollCounter('list');
    run(c, 2, [ayah(0, 400), ayah(1, 700)]);
    expect(run(c, 0.2, [ayah(0, 200), ayah(1, 500)])).toEqual([0]);
    expect(run(c, 5, [ayah(0, 200), ayah(1, 500)])).toEqual([]);
  });

  it('does not count āyāt flung past', () => {
    const c = new ScrollCounter('list');
    c.tick(0.2, [ayah(0, 100), ayah(1, 400)], LINE, false);
    expect(c.tick(0.2, [ayah(40, 400)], LINE, false)).toEqual([]);
  });

  it('counts one scrolled off the top after its time', () => {
    const c = new ScrollCounter('list');
    run(c, 2, [ayah(0, 400)]);
    expect(c.tick(0.2, [ayah(1, 400)], LINE, false)).toEqual([0]);
  });

  it('at the end, the āyāt left on screen count one after another', () => {
    const c = new ScrollCounter('list');
    const left = [ayah(0, 400), ayah(1, 500), ayah(2, 600)];
    expect(run(c, 2, left, true)).toEqual([]);
    expect(run(c, 1.4, left, true)).toEqual([0]);
    expect(run(c, 7, left, true)).toEqual([1, 2]);
  });

  it('going on to the next surah counts only what was on screen long enough', () => {
    const c = new ScrollCounter('page');
    run(c, 1.2, [ayah(0, 400), ayah(1, 500, 50)]);
    expect(c.settle()).toEqual([0]);
    expect(c.settle()).toEqual([]);
  });
});

describe('a session', () => {
  const T = Date.parse('2026-12-14T10:00:00.000Z');
  let n = 0;
  const recorder = (source: 'read' | 'listen' = 'read') =>
    new QuranSessionRecorder(source, '2026-12-14', () => `session-${++n}`);

  it('tells 12 minutes of tafsir from 3 minutes of reading', () => {
    const r = recorder();
    r.mode = 'khatam';
    for (let s = 1; s <= 180; s++) {
      r.addTime({ surah: 2, ayah: 254, sec: 1, until: T + s * 1000 });
    }
    r.addAyat(2, [254]);
    for (let s = 181; s <= 900; s++) {
      r.addTime({ surah: 2, ayah: 255, sec: 1, until: T + s * 1000, tafsirEdition: 169 });
    }
    expect(r.body()).toMatchObject({
      startedAt: '2026-12-14T10:00:00.000Z',
      endedAt: '2026-12-14T10:15:00.000Z',
      activeDurationSec: 900,
      tafsirSec: 720,
      ayahCount: 1,
      mode: 'khatam',
      parts: [{ surah: 2, sec: 900, ayat: 1, from: 254, to: 254 }],
      tafsir: [{ surah: 2, ayah: 255, edition: 169, sec: 720 }],
    });
  });

  it('keeps the time spent writing a note apart from the reading', () => {
    const r = recorder();
    r.addTime({ surah: 2, ayah: 286, sec: 60, until: T + 60_000 });
    r.addTime({ surah: 2, ayah: 286, sec: 120, until: T + 180_000, note: true });
    r.addTime({ surah: 3, ayah: 8, sec: 3, until: T + 183_000, note: true }); // a glance
    expect(r.body()).toMatchObject({
      activeDurationSec: 183,
      tafsirSec: 0,
      notesSec: 123,
      notes: [{ surah: 2, ayah: 286, sec: 120 }],
    });
    expect(stillnessAllowedMs({ writing: true })).toBe(180_000);
  });

  it('keeps each surah heard apart inside one session', () => {
    const r = recorder('listen');
    r.addTime({ surah: 18, sec: 900, until: T + 900_000 });
    r.addAyat(18, [1, 2, 3]);
    r.addTime({ surah: 36, sec: 1200, until: T + 2_100_000 });
    r.addTime({ surah: 67, sec: 600, until: T + 2_700_000 });
    const b = r.body()!;
    expect(b.activeDurationSec).toBe(2700); // 15 + 20 + 10 minutes
    expect(b.parts.map((p) => [p.surah, p.sec])).toEqual([
      [18, 900],
      [36, 1200],
      [67, 600],
    ]);
    expect(Date.parse(b.endedAt) - Date.parse(b.startedAt)).toBe(2_700_000);
  });

  it('a long break or a new day starts a new session and hands over the old one', () => {
    const r = recorder();
    const first = r.sessionId;
    r.addTime({ surah: 1, ayah: 1, sec: 60, until: T + 60_000 });
    expect(r.rollover(T + 5 * 60_000, '2026-12-14')).toEqual({ rolled: false, finished: null });
    const broke = r.rollover(T + 60 * 60_000, '2026-12-14');
    expect(broke.finished).toMatchObject({ clientSessionId: first, activeDurationSec: 60 });
    expect(r.sessionId).not.toBe(first);
    expect(r.body()).toBeNull();
    expect(r.rollover(T + 61 * 60_000, '2026-12-15')).toEqual({ rolled: true, finished: null });
    expect(r.sessionDay).toBe('2026-12-15');
  });

  it('a glance at the page or the tafsir is not kept', () => {
    const r = recorder();
    r.addTime({ surah: 1, ayah: 1, sec: 4, until: T });
    expect(r.body()).toBeNull();
    r.addTime({ surah: 1, ayah: 1, sec: 3, until: T + 3000, tafsirEdition: 169 });
    expect(r.body()).toMatchObject({ tafsirSec: 3, tafsir: [] });
  });

  it('an open page is taken as left after a time that fits what is on it', () => {
    expect(stillnessAllowedMs({ words: 4 })).toBe(60_000);
    expect(stillnessAllowedMs({ words: 50 })).toBe(180_000);
    expect(stillnessAllowedMs({ words: 128 })).toBe(300_000);
    expect(stillnessAllowedMs({ tafsirChars: 200 })).toBe(120_000);
    expect(stillnessAllowedMs({ tafsirChars: 12_000 })).toBe(420_000);
  });
});
