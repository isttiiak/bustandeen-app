import { QURAN_DUAS } from '@/content/quran/special';
import { getSurah } from '@/content/quran/text';
import type { NewOp, OutboxOp } from '@/sync/outbox/repo';

import type { QuranNote, QuranSummary, QuranTrack } from '../types';
import { addAyat, advanceKhatam, ayahIndex } from './ayahRanges';
import type { QuranSessionBody } from './session';

// Quran writes as outbox ops (web `hooks/useQuran.ts`). Reading adds up, so every reading is its own op and the server
// drops a repeat by the op id. The others set one thing to a state: the last one queued for a key is the one sent.

export const QURAN_DOMAIN = 'quran';
export const READ_PATH = '/quran/read-ayat';
export const RESUME_PATH = '/quran/resume';
export const PROFILE_PATH = '/quran/profile';
export const BOOKMARK_PATH = '/quran/bookmark';
export const DUA_PATH = '/quran/dua-bookmark';
export const NOTES_PATH = '/quran/notes';
export const KHATAM_START_PATH = '/quran/khatam/start';
export const SESSION_PATH = '/quran/session';

/** The moment of the tap. `today` is the counter day (CLAUDE.md rule 5), never worked out again later. */
export interface Clock {
  today: string;
  timezoneOffset: number;
}

export interface ReadVars {
  surah: number;
  track: QuranTrack;
  /** Which āyāt of the surah, each once per reading; empty only with `completedSurah`. */
  ayat: readonly number[];
  completedSurah?: boolean;
}

export interface ResumeVars {
  surah: number;
  /** 0: the surah has no place to come back to. */
  ayah: number;
  /** [first, furthest] āyah of this reading. */
  reach?: readonly [number, number];
}

/** One field each, so a new goal never replaces a waiting khatam place. */
export type ProfileVars =
  { dailyGoalAyat: number } | { currentAyah: number } | { sessionDetails: boolean };

export interface BookmarkVars {
  surah: number;
  ayah: number;
  /** The state wanted, never "the other one": sending it twice changes nothing. Needs P6-05 on the server. */
  saved: boolean;
}

export interface DuaVars {
  duaId: string;
  /** The state wanted, as for an āyah. */
  saved: boolean;
}

export interface NoteVars {
  surah: number;
  ayah: number;
  /** The whole note; empty removes it. Private: never in a log, an error or a report. */
  text: string;
}

type ReadBody = ReadVars & { date: string; count: number };

export type QuranOp =
  | { kind: 'read'; body: ReadBody }
  | { kind: 'resume'; body: ResumeVars }
  | { kind: 'profile'; body: ProfileVars }
  | { kind: 'bookmark'; body: BookmarkVars }
  | { kind: 'dua'; body: DuaVars }
  | { kind: 'note'; body: NoteVars & { at: string } }
  | { kind: 'khatam'; body: { at: string } }
  | { kind: 'session'; body: QuranSessionBody };

export type KeyedOp = NewOp & { key: string };

/** A bug in the caller, never a person's input: the server would refuse it for good. */
function assertAyat(surah: number, ayat: readonly number[], lowest = 1): void {
  const last = getSurah(surah)?.ayahs ?? 0;
  if (!last || ayat.some((a) => !Number.isInteger(a) || a < lowest || a > last)) {
    throw new Error('A Quran write names an āyah that does not exist');
  }
}

const opOf = (
  ownerUid: string,
  method: NewOp['method'],
  path: string,
  body: object,
  { today, timezoneOffset }: Clock
): NewOp => ({
  ownerUid,
  domain: QURAN_DOMAIN,
  method,
  path,
  body: { ...body, timezoneOffset },
  trackingDay: today,
});

export function readOp(uid: string, vars: ReadVars, clock: Clock): NewOp {
  assertAyat(vars.surah, vars.ayat);
  if (vars.ayat.length === 0 && !vars.completedSurah) throw new Error('A reading without āyāt');
  const { ayat, ...rest } = vars;
  const body = {
    date: clock.today,
    count: ayat.length,
    ...rest,
    ...(ayat.length ? { ayat: [...ayat] } : {}),
  };
  return opOf(uid, 'POST', READ_PATH, body, clock);
}

const REACH_MAX = 286;

export function resumeOp(uid: string, vars: ResumeVars, clock: Clock): KeyedOp {
  assertAyat(vars.surah, [vars.ayah], 0);
  const { reach, ...place } = vars;
  const body = {
    ...place,
    // At the end of al-Baqarah the reading has reached 287, which the server refuses.
    ...(reach ? { reach: reach.map((a) => Math.min(a, REACH_MAX)) } : {}),
  };
  return {
    ...opOf(uid, 'PUT', RESUME_PATH, body, clock),
    key: `quran:resume:${vars.surah}`,
  };
}

export function profileOp(uid: string, vars: ProfileVars, clock: Clock): KeyedOp {
  return {
    ...opOf(uid, 'PATCH', PROFILE_PATH, vars, clock),
    key: `quran:profile:${Object.keys(vars).sort().join()}`,
  };
}

export function bookmarkOp(uid: string, vars: BookmarkVars, clock: Clock): KeyedOp {
  assertAyat(vars.surah, [vars.ayah]);
  return {
    ...opOf(uid, 'POST', BOOKMARK_PATH, vars, clock),
    key: `quran:bookmark:${vars.surah}:${vars.ayah}`,
  };
}

export function duaOp(uid: string, vars: DuaVars, clock: Clock): KeyedOp {
  if (!QURAN_DUAS.some((d) => d.id === vars.duaId)) throw new Error('A dua that does not exist');
  return { ...opOf(uid, 'POST', DUA_PATH, vars, clock), key: `quran:dua:${vars.duaId}` };
}

export const NOTE_MAX = 4000;
export const noteOpKey = ({ surah, ayah }: { surah: number; ayah: number }) =>
  `quran:note:${surah}:${ayah}`;

/** `at` is for the screen only: the server notes its own time. */
export function noteOp(uid: string, vars: NoteVars, at: string, clock: Clock): KeyedOp {
  assertAyat(vars.surah, [vars.ayah]);
  if (vars.text.length > NOTE_MAX) throw new Error('A note is longer than the server takes');
  return { ...opOf(uid, 'PUT', NOTES_PATH, { ...vars, at }, clock), key: noteOpKey(vars) };
}

/** `at` is for the screen only; the server notes its own time, and a second start changes nothing there. */
export function khatamStartOp(uid: string, at: string, clock: Clock): KeyedOp {
  return {
    ...opOf(uid, 'POST', KHATAM_START_PATH, { at }, clock),
    key: 'quran:khatam:start',
  };
}

/** A session as it stands: each save takes the place of the one before, here and on the server, by the session's id. */
export function sessionOp(uid: string, body: QuranSessionBody, clock: Clock): KeyedOp {
  return {
    ...opOf(uid, 'POST', SESSION_PATH, body, { ...clock, today: body.date }),
    key: `quran:session:${body.clientSessionId}`,
  };
}

const KINDS: Record<string, QuranOp['kind']> = {
  [READ_PATH]: 'read',
  [RESUME_PATH]: 'resume',
  [PROFILE_PATH]: 'profile',
  [BOOKMARK_PATH]: 'bookmark',
  [DUA_PATH]: 'dua',
  [NOTES_PATH]: 'note',
  [KHATAM_START_PATH]: 'khatam',
  [SESSION_PATH]: 'session',
};

/** The Quran write an outbox row holds; null for a row that is not one. */
export function quranOpOf(op: Pick<OutboxOp, 'path' | 'body'>): QuranOp | null {
  const kind = KINDS[op.path];
  if (!kind) return null;
  try {
    const body: unknown = JSON.parse(op.body);
    return typeof body === 'object' && body !== null ? ({ kind, body } as QuranOp) : null;
  } catch {
    return null;
  }
}

const without = <T>(map: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));

/** What the server counts for a reading (`addAyatReading`). `day` is the day the summary is of. */
function afterReading(s: QuranSummary, day: string, b: ReadBody): QuranSummary {
  const indexes = (b.ayat ?? []).map((a) => ayahIndex(b.surah, a));
  let { profile, khatamAhead } = s;
  let added = new Set(indexes).size;
  let onTrack = added;
  if (b.track === 'khatam') {
    const ahead = khatamAhead ?? [];
    added = addAyat(
      ahead,
      indexes.filter((i) => i >= profile.currentAyah)
    ).added;
    const next = advanceKhatam(profile.currentAyah, ahead, indexes);
    onTrack = next.advanced;
    khatamAhead = next.ahead;
    profile = {
      ...profile,
      currentAyah: next.bookmark,
      khatmCount: profile.khatmCount + (next.completed ? 1 : 0),
    };
  }
  const out = { ...s, profile, khatamAhead };
  if (b.date !== day) return out;
  const todayAyat = s.todayAyat + added;
  return {
    ...out,
    todayAyat,
    todayByTrack: { ...s.todayByTrack, [b.track]: s.todayByTrack[b.track] + onTrack },
    goalMet: profile.dailyGoalAyat > 0 && todayAyat >= profile.dailyGoalAyat,
  };
}

/** The server refuses a new one on a full list (P6-05). */
export const SAVED_MAX = 500;

/** The summary of `day` after one write. */
export function summaryAfter(s: QuranSummary, day: string, op: QuranOp): QuranSummary {
  switch (op.kind) {
    case 'read':
      return afterReading(s, day, op.body);
    case 'resume': {
      const { surah, ayah, reach } = op.body;
      const key = String(surah);
      const readerPos = without(s.profile.readerPos, key);
      const readerReach = without(s.profile.readerReach, key);
      if (ayah > 0) readerPos[key] = ayah;
      if (ayah > 0 && reach) readerReach[key] = [...reach];
      return { ...s, profile: { ...s.profile, readerPos, readerReach } };
    }
    case 'profile': {
      const { body } = op;
      if ('dailyGoalAyat' in body) {
        const { dailyGoalAyat } = body;
        return {
          ...s,
          profile: { ...s.profile, dailyGoalAyat },
          goalMet: dailyGoalAyat > 0 && s.todayAyat >= dailyGoalAyat,
        };
      }
      if ('currentAyah' in body) {
        // What was read ahead belonged to the old place.
        const profile = { ...s.profile, currentAyah: body.currentAyah };
        return { ...s, profile, khatamAhead: [] };
      }
      return { ...s, profile: { ...s.profile, sessionDetails: body.sessionDetails } };
    }
    case 'bookmark': {
      const { surah, ayah, saved } = op.body;
      const has = s.bookmarks.some((b) => b.surah === surah && b.ayah === ayah);
      if (has === saved || (saved && s.bookmarks.length >= SAVED_MAX)) return s;
      return {
        ...s,
        bookmarks: saved
          ? [{ surah, ayah }, ...s.bookmarks]
          : s.bookmarks.filter((b) => b.surah !== surah || b.ayah !== ayah),
      };
    }
    case 'dua': {
      const { duaId, saved } = op.body;
      const now = s.profile.savedDuas ?? [];
      if (now.includes(duaId) === saved || (saved && now.length >= SAVED_MAX)) return s;
      const savedDuas = saved ? [...now, duaId] : now.filter((id) => id !== duaId);
      return { ...s, profile: { ...s.profile, savedDuas } };
    }
    case 'khatam': {
      const khatamStartedAt = s.profile.khatamStartedAt ?? op.body.at;
      return { ...s, profile: { ...s.profile, khatamStartedAt } };
    }
    case 'note':
    case 'session':
      return s; // no number of the summary
  }
}

/** The server's summary with the person's unsent writes laid over it. */
export const summaryAsShown = (
  server: QuranSummary,
  day: string,
  ops: readonly QuranOp[]
): QuranSummary => ops.reduce((s, op) => summaryAfter(s, day, op), server);

/** The notes after one write of a note: it comes first, as on the server. */
export function notesAfter(notes: readonly QuranNote[], op: QuranOp): readonly QuranNote[] {
  if (op.kind !== 'note') return notes;
  const { surah, ayah, text, at } = op.body;
  const rest = notes.filter((n) => n.surah !== surah || n.ayah !== ayah);
  return text ? [{ surah, ayah, text, writtenAt: at }, ...rest] : rest;
}

/** The server's notes with the unsent ones laid over them, and first the ones it refused: their text is only here. */
export const notesAsShown = (
  server: readonly QuranNote[],
  ops: readonly QuranOp[],
  refused: readonly QuranNote[]
): readonly QuranNote[] => {
  const kept = new Set(refused.map(noteOpKey));
  return [...refused, ...ops.reduce(notesAfter, server).filter((n) => !kept.has(noteOpKey(n)))];
};

/** A summary saved on another day, for today without a connection: places, bookmarks, goal and khatam still hold;
 *  nothing has been read today. */
export const carriedOver = (s: QuranSummary): QuranSummary => ({
  ...s,
  todayAyat: 0,
  todayByTrack: { khatam: 0, read: 0, listen: 0 },
  goalMet: false,
});
