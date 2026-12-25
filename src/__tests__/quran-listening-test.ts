import { fetchRecitation } from '@/features/quran/api/recitation';
import { ayahStretches, ListenMeter } from '@/features/quran/logic/listenMeter';
import { createListening } from '@/features/quran/logic/listening';
import { clearListenPlace, getListenPlace, saveListenPlace } from '@/features/quran/listenPrefs';
import type { ReciterId } from '@/features/quran/logic/reciters';
import type { QuranSessionBody } from '@/features/quran/logic/session';
import type { ReadVars } from '@/features/quran/logic/writes';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import type { OpenSound, Sound } from '@/platform/recitation';

// P6-15: listening to whole surahs (web `utils/listenMeter.ts`, `QuranAudioPlayer.tsx`, `useListenResume.ts`).

const mockRequest = jest.fn();
jest.mock('@/lib/api', () => ({ api: { request: (...a: unknown[]) => mockRequest(...a) } }));

const T = Date.UTC(2026, 11, 25, 12);

describe('listening time (the website’s own cases, quranTracking.test.ts)', () => {
  const equal = (duration: number, total: number) => ayahStretches(duration, total);

  it('counts the minutes a locked phone played, not the ticks it missed', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    let { sec } = m.advance(669, T + 669_000);
    sec += m.advance(1255, T + 1_255_000).sec;
    expect(Math.round(sec)).toBe(1255);
    expect(m.ayatHeard(equal(1255, 118))).toHaveLength(118);
  });

  it('says when the last second was heard, even if the phone woke up much later', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    expect(m.advance(600, T + 4 * 3_600_000)).toEqual({ sec: 600, until: T + 600_000 });
  });

  it.each([0.5, 0.75, 1.25, 1.5])('at %sx counts the minutes spent, and every āyah', (speed) => {
    const m = new ListenMeter();
    m.markAt(0, T);
    const spent = 1200 / speed;
    expect(m.advance(1200, T + spent * 1000, false, speed).sec).toBeCloseTo(spent);
    expect(m.ayatHeard(equal(1200, 118))).toHaveLength(118);
  });

  it('a seek, a pause or a stall is not listening', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    m.advance(10, T + 10_000);
    m.markAt(500, T + 10_500);
    expect(m.advance(501, T + 11_500).sec).toBe(1);
    expect(m.advance(501, T + 60_000).sec).toBe(0);
    m.markAt(501, T + 900_000);
    expect(m.advance(502, T + 901_000).sec).toBe(1);
    expect(m.advance(900, T + 902_000).sec).toBe(3);
  });

  it('moving on from a surah that ended adds nothing', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    m.advance(11.4, T + 11_400);
    m.reset();
    expect(m.advance(11.4, T + 60_000).sec).toBe(0);
    expect(m.heardSec()).toBe(0);
  });

  it('"Continue" finishes the āyah it stopped in, and counts none of those before', () => {
    const m = new ListenMeter();
    expect(m.continueFrom(34, equal(100, 10))).toEqual([1, 2, 3]);
    expect(new ListenMeter().continueFrom(39.5, equal(100, 10))).toEqual([1, 2, 3, 4]);
    m.markAt(34, T);
    m.advance(51, T + 17_000);
    expect(m.ayatHeard(equal(100, 10))).toEqual([4, 5]);
  });

  it('back at the start, what plays next is a new listening', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    m.advance(50, T + 50_000);
    m.markAt(0, T + 50_000);
    expect(m.advance(0, T + 51_000, true).sec).toBe(0);
    expect(m.ayatHeard(equal(100, 10))).toHaveLength(5);
    m.advance(20, T + 71_000, true);
    expect(m.ayatHeard(equal(100, 10))).toEqual([1, 2]);
  });

  it('hearing a passage again adds time but no new āyāt', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    m.advance(50, T + 50_000);
    m.markAt(20, T + 50_000);
    expect(m.advance(50, T + 80_000).sec).toBe(30);
    expect(m.ayatHeard(equal(100, 10))).toEqual([1, 2, 3, 4, 5]);
    expect(m.heardSec()).toBe(50);
  });

  it('starting in the middle counts only whole āyāt heard', () => {
    const m = new ListenMeter();
    m.markAt(25, T);
    m.advance(50, T + 25_000);
    expect(m.ayatHeard(equal(100, 10))).toEqual([4, 5]);
  });
});

describe('the recording’s own āyah times', () => {
  const times = [
    [1, 0, 50_000],
    [2, 50_000, 60_000],
    [3, 60_000, 100_000],
  ] as const;

  it('are used instead of equal shares', () => {
    const m = new ListenMeter();
    m.markAt(0, T);
    m.advance(45, T + 45_000);
    expect(m.ayatHeard(ayahStretches(100, 3))).toEqual([1]);
    expect(m.ayatHeard(ayahStretches(100, 3, times))).toEqual([]);
    m.advance(60, T + 60_000);
    expect(m.ayatHeard(ayahStretches(100, 3, times))).toEqual([1, 2]);
  });

  it.each([
    ['one is missing', times.slice(1)],
    ['they are out of order', [times[1], times[0], times[2]]],
    ['one ends before it begins', [times[0], [2, 60_000, 50_000], times[2]]],
    ['they go past the file', [times[0], times[1], [3, 60_000, 200_000]]],
  ])('but not when %s', (_why, bad) => {
    expect(ayahStretches(90, 3, bad as never)).toEqual(ayahStretches(90, 3));
  });
});

/** A surah of 4 āyāt (al-Ikhlāṣ), 10 s each, on a player that is told where it is. */
function visit({ owner = 'a' as string | null, counts = true, speed = 1 } = {}) {
  const w = { now: T, today: '2026-12-25', account: owner, offline: false, counts };
  const reads: (ReadVars & { day: string })[] = [];
  const sessions: QuranSessionBody[] = [];
  const calls: string[] = [];
  let id = 0;
  let player: OpenSound | null = null;
  const listening = createListening(
    {
      owner,
      account: () => w.account,
      today: () => w.today,
      now: () => w.now,
      newId: () => `session-${++id}`,
      countsAsAyat: () => w.counts,
      speed: () => speed,
      names: (s, r) => ({ title: String(s), artist: r }),
      recitation: async () => {
        if (w.offline) throw new Error('offline');
        return { url: 'https://download.quranicaudio.com/x.mp3', ayat: [] };
      },
      open: async (sound) => {
        player = sound;
        calls.push(`open ${sound.from}`);
        return {
          play: () => calls.push('play'),
          pause: () => calls.push('pause'),
          seek: (s) => calls.push(`seek ${s}`),
          setSpeed: (s) => calls.push(`speed ${s}`),
          close: () => calls.push('close'),
        };
      },
      place: { get: getListenPlace, save: saveListenPlace, clear: clearListenPlace },
      readAyat: (vars, day) => void reads.push({ ...vars, day }),
      saveSession: (b) => void sessions.push(b),
      onSent: () => undefined,
    },
    { surah: 112, reciter: 'dossari' }
  );
  const tell = (s: Partial<Sound>) =>
    player?.onSound({
      playing: true,
      buffering: false,
      at: 0,
      duration: 40,
      ended: false,
      ...s,
    });
  /** Plays on from one second to another, told twice a second of the clock. */
  const hear = (from: number, to: number) => {
    tell({ at: from });
    for (let at = from; at < to;) {
      const step = Math.min(0.5, to - at);
      at += step * speed;
      w.now += step * 1000;
      tell({ at: Math.min(at, to) });
    }
  };
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  const play = async () => {
    listening.toggle();
    await settle();
  };
  const fail = () => player?.onFailed();
  return { w, reads, sessions, calls, listening, tell, hear, play, settle, fail };
}

beforeEach(() => {
  mockRequest.mockReset();
  prefStore.remove(PREF_KEYS.quranListenPos);
});

describe('one visit', () => {
  it('a surah heard to its end: its āyāt, its time, and the whole surah once', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 40);
    v.tell({ at: 40, playing: false, ended: true });
    expect(v.reads.flatMap((r) => r.ayat)).toEqual([1, 2, 3, 4]);
    expect(v.reads.filter((r) => r.completedSurah)).toEqual([
      { surah: 112, track: 'listen', ayat: [], completedSurah: true, day: '2026-12-25' },
    ]);
    expect(v.sessions.at(-1)).toMatchObject({
      source: 'listen',
      activeDurationSec: 40,
      ayahCount: 4,
      surahs: [112],
    });
    // One surah at a time: nothing plays next, and there is nothing to continue.
    expect(v.listening.get()).toMatchObject({ phase: 'idle', at: 0, surah: 112 });
    expect(v.calls).toEqual(['open 0', 'close']);
    expect(getListenPlace(112, 'dossari')).toBeNull();
  });

  it('a seek adds no time and no āyāt', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 6);
    v.listening.seek(35);
    v.hear(35, 40);
    v.tell({ at: 40, playing: false, ended: true });
    expect(v.reads).toEqual([]);
    expect(v.listening.get().todaySec).toBe(11);
  });

  it('a pause sends what was heard and keeps the place; the lock screen can go on', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 12);
    v.listening.toggle();
    expect(v.calls).toContain('pause');
    v.tell({ at: 12, playing: false });
    expect(v.reads).toEqual([{ surah: 112, track: 'listen', ayat: [1], day: '2026-12-25' }]);
    expect(getListenPlace(112, 'dossari')).toBe(12);
    v.w.now += 600_000;
    v.hear(12, 20);
    expect(v.listening.get().phase).toBe('playing');
    v.listening.leave();
    expect(v.reads[1]).toMatchObject({ ayat: [2] });
    expect(v.sessions.at(-1)?.activeDurationSec).toBe(20);
  });

  it('continues a little before the place, without counting what came before', async () => {
    saveListenPlace(112, 'dossari', 25, T);
    const v = visit();
    expect(v.listening.get().offer).toBe(25);
    v.listening.continueListening();
    await v.settle();
    expect(v.calls).toEqual(['open 23']);
    v.hear(23, 40);
    v.tell({ at: 40, playing: false, ended: true });
    expect(v.reads.flatMap((r) => r.ayat)).toEqual([3, 4]);
    expect(v.reads.some((r) => r.completedSurah)).toBe(false);
  });

  it('starting over forgets the place; another reciter has none', () => {
    saveListenPlace(112, 'dossari', 25, T);
    const v = visit();
    v.listening.setReciter('husary' as ReciterId);
    expect(v.listening.get().offer).toBeNull();
    v.listening.setReciter('dossari');
    expect(v.listening.get().offer).toBe(25);
    v.listening.startOver();
    expect(getListenPlace(112, 'dossari')).toBeNull();
  });

  it('the same surah by another reciter: what was heard of it is not counted again', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 20);
    v.listening.setReciter('husary');
    await v.play();
    v.hear(0, 40);
    v.tell({ at: 40, ended: true, playing: false });
    expect(v.reads.flatMap((r) => r.ayat).sort()).toEqual([1, 2, 3, 4]);
  });

  it('an account that has left leaves no place behind', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 20);
    prefStore.remove(PREF_KEYS.quranListenPos);
    v.w.account = null;
    v.listening.leave();
    expect(prefStore.getString(PREF_KEYS.quranListenPos)).toBeUndefined();
  });

  it('without a connection it says so, and tries again from the same place', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 12);
    v.fail();
    expect(v.listening.get()).toMatchObject({ phase: 'failed', at: 12 });
    expect(v.reads[0]).toMatchObject({ ayat: [1] });
    v.w.offline = true;
    await v.play();
    expect(v.listening.get().phase).toBe('failed');
    v.w.offline = false;
    await v.play();
    expect(v.calls.at(-1)).toBe('open 12');
    v.hear(12, 20);
    v.listening.flush();
    expect(v.reads[1]).toMatchObject({ ayat: [2] });
  });

  it('leaving while it is still opening closes the player that arrives late', async () => {
    const v = visit();
    v.listening.toggle();
    v.listening.leave();
    await v.settle();
    expect(v.calls).toEqual([]);
    expect(v.listening.get().phase).toBe('idle');
  });

  it('with "count listening" off only the time is kept', async () => {
    const v = visit({ counts: false });
    await v.play();
    v.hear(0, 20);
    v.listening.leave();
    expect(v.reads).toEqual([]);
    expect(v.sessions.at(-1)?.activeDurationSec).toBe(20);
  });

  it('a guest’s listening, and that of an account that left, is sent nowhere', async () => {
    const guest = visit({ owner: null });
    await guest.play();
    guest.hear(0, 20);
    guest.listening.leave();
    const gone = visit();
    await gone.play();
    gone.hear(0, 4);
    gone.w.account = 'b';
    gone.hear(4, 20);
    gone.listening.leave();
    for (const v of [guest, gone]) expect([v.reads, v.sessions]).toEqual([[], []]);
  });

  it('what was heard before the day changed stays on its day', async () => {
    const v = visit();
    await v.play();
    v.hear(0, 11);
    v.w.today = '2026-12-26';
    v.w.now += 30_000;
    v.hear(11, 21);
    v.listening.leave();
    expect(v.reads.map((r) => [r.day, r.ayat])).toEqual([
      ['2026-12-25', [1]],
      ['2026-12-26', [2]],
    ]);
    expect(new Set(v.sessions.map((s) => s.date)).size).toBe(2);
  });
});

describe('where the sound comes from (doc 05)', () => {
  const answer = (url: unknown) =>
    mockRequest.mockResolvedValue({ ok: true, url, ayat: [[1, 0, 9]] });

  it('asks our server, without an account', async () => {
    answer('https://download.quranicaudio.com/qdc/a/1.mp3');
    await expect(fetchRecitation('dossari', 1)).resolves.toMatchObject({ ayat: [[1, 0, 9]] });
    expect(mockRequest).toHaveBeenCalledWith('/quran/recitation', {
      query: { reciter: 'dossari', surah: 1 },
      auth: 'none',
    });
  });

  it('leaves the server’s length out: it is cut to whole seconds, so the last āyah can end after it', async () => {
    // al-Ikhlāṣ by as-Sudais, live on 2026-12-25: `durationMs` 12000, the file 12.85 s.
    const ayat = [[1, 0, 12_850]];
    const url = 'https://download.quranicaudio.com/qdc/a/112.mp3';
    mockRequest.mockResolvedValue({ ok: true, url, durationMs: 12_000, ayat });
    await expect(fetchRecitation('sudais', 112)).resolves.toEqual({ url, ayat });
  });

  it.each([
    'https://quranicaudio.com.evil.example/1.mp3',
    'https://evilquranicaudio.com/1.mp3',
    'http://download.quranicaudio.com/1.mp3',
    'https://other.quranicaudio.com/1.mp3',
    'https://audio.qurancdn.com/1.mp3',
    undefined,
  ])('plays nothing from %s', async (url) => {
    answer(url);
    await expect(fetchRecitation('dossari', 1)).rejects.toMatchObject({ kind: 'decode' });
  });
});
