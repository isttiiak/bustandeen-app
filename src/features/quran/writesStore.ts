import { getUserTimezoneOffset } from '@bustandeen/core';
import type { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/lib/api/errors';
import { counterDay } from '@/lib/days';
import {
  getCacheOwner,
  ownedKey,
  queryClient as appQueryClient,
  subscribeCacheOwner,
} from '@/lib/query';
import { appOutbox, queueAccount, subscribeAppOutbox, type OutboxListener } from '@/sync/appOutbox';
import type { Outbox } from '@/sync/outbox/engine';
import type { NewOp, OutboxOp } from '@/sync/outbox/repo';

import { clearSessionDetails, resetKhatam } from './api/summary';
import {
  bookmarkOp,
  duaOp,
  khatamStartOp,
  noteOp,
  noteOpKey,
  NOTES_PATH,
  notesAfter,
  profileOp,
  QURAN_DOMAIN,
  quranOpOf,
  readOp,
  resumeOp,
  SESSION_PATH,
  sessionOp,
  summaryAfter,
  type BookmarkVars,
  type Clock,
  type DuaVars,
  type KeyedOp,
  type NoteVars,
  type ProfileVars,
  type QuranOp,
  type ReadVars,
  type ResumeVars,
} from './logic/writes';
import { withoutDetails, type QuranSessionBody } from './logic/session';
import type { QuranNote, QuranSummary } from './types';

// Quran writes (P6-06), as the fasting writes (P7-04): saved in the outbox first and shown at once, by laying the
// account's unsent writes over the server's copy. They are read from the outbox table, so an app kill loses nothing.

/** The place moves with every āyah: it is saved at once, and sent when the reading rests this long (web). */
export const PLACE_REST_MS = 1500;
/** Saving a note waits this long for the server's answer (a connection that has just died gives none); then it goes on by
 *  itself. The text is on the phone from the first moment. */
export const NOTE_WAIT_MS = 3000;

/** What became of a note: in the account, kept on the phone until it can be sent, or refused (its text stays). */
export type NoteFate = 'saved' | 'waiting' | 'refused';

/** Which write did not go through, for the message. */
export type Dropped = 'savedFull' | 'notesFull' | 'note' | 'other';

export interface QuranWritesState {
  /** Whose writes these are; null for a guest. */
  owner: string | null;
  /** The unsent writes are known. */
  ready: boolean;
  /** Unsent writes, oldest first. */
  ops: readonly QuranOp[];
  /** Writes the server refused, or too old to send, since the person last saw the message. A place or a
   *  session is not counted: the person did not ask to save it. */
  dropped: number;
  /** The last of those. */
  lastDropped: Dropped | null;
  /** Notes that did not go through, newest first: the text is the person's, and is kept until they deal with it. */
  refusedNotes: readonly QuranNote[];
}

export interface QuranWritesDeps {
  outbox: () => Promise<Outbox>;
  /** The account writes are queued for (signed in; sent once the server has confirmed it), else null. */
  account: () => string | null;
  /** The account whose server copy the cache holds. */
  cacheOwner: () => string | null;
  subscribeOwner: (listener: () => void) => () => void;
  subscribeOutbox: (listener: OutboxListener) => () => void;
  queryClient: () => QueryClient;
  clock: () => Clock;
  resetKhatam: (uid: string) => Promise<void>;
  clearSessionDetails: (uid: string) => Promise<void>;
}

/** Kept by the reader itself, not by a tap of the person's. */
const isQuiet = (op: QuranOp | null) => op?.kind === 'resume' || op?.kind === 'session';

/** The server's answer to one note too many; a wrong body gets 400. */
const NOTES_FULL = /\b422$/;

function refusedNotesOf(rows: readonly OutboxOp[]): QuranNote[] {
  const latest = new Map<string, QuranNote>();
  for (const row of rows) {
    const op = row.path === NOTES_PATH ? quranOpOf(row) : null;
    if (op?.kind !== 'note' || !op.body.text) continue;
    const { surah, ayah, text, at } = op.body;
    const refused = NOTES_FULL.test(row.lastError ?? '') ? 'full' : 'other';
    latest.set(noteOpKey(op.body), { surah, ayah, text, writtenAt: at, refused });
  }
  return [...latest.values()].reverse();
}

const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

export function createQuranWrites(deps: QuranWritesDeps) {
  let outbox: Outbox | null = null;
  let starting: Promise<Outbox> | null = null;
  let state: QuranWritesState = {
    owner: null,
    ready: false,
    ops: [],
    dropped: 0,
    lastDropped: null,
    refusedNotes: [],
  };
  /** To read again: a sent write changed numbers that only the server can work out (the streak). */
  const outdated = new Set<'summary' | 'notes'>();
  /** Notes whose sheet is still open, by op id: it says itself what became of them. */
  const awaited = new Map<string, (fate: NoteFate) => void>();
  let resting: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();
  const stops: (() => void)[] = [];

  const publish = (next: QuranWritesState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  function reload(): void {
    const owner = deps.cacheOwner();
    const rows = outbox && owner ? outbox.unsentOps(owner, QURAN_DOMAIN) : [];
    const same = owner === state.owner;
    publish({
      owner,
      ready: outbox !== null,
      ops: rows.map(quranOpOf).filter((o): o is QuranOp => o !== null),
      dropped: same ? state.dropped : 0,
      lastDropped: same ? state.lastDropped : null,
      refusedNotes: outbox && owner ? refusedNotesOf(outbox.refusedOps(owner, QURAN_DOMAIN)) : [],
    });
  }

  const summaries = (uid: string) => ownedKey(uid, QURAN_DOMAIN, 'summary');
  const notes = (uid: string) => ownedKey(uid, QURAN_DOMAIN, 'notes');
  const readAgain = (uid: string, what: 'summary' | 'notes' = 'summary') =>
    void deps
      .queryClient()
      .invalidateQueries({ queryKey: what === 'notes' ? notes(uid) : summaries(uid) });

  function whyDropped(op: QuranOp | null, failed: boolean): Dropped {
    if ((op?.kind === 'bookmark' || op?.kind === 'dua') && op.body.saved && failed) {
      return 'savedFull';
    }
    if (op?.kind !== 'note' || !op.body.text) return 'other';
    const key = noteOpKey(op.body);
    const kept = state.refusedNotes.find((n) => noteOpKey(n) === key);
    return kept?.refused === 'full' ? 'notesFull' : 'note';
  }

  /** Changes the saved copies as the server just did, so nothing jumps back until they are read again. */
  function changeCopies(uid: string, change: (s: QuranSummary, day: string) => QuranSummary) {
    const qc = deps.queryClient();
    for (const { queryKey, state: q } of qc.getQueryCache().findAll({ queryKey: summaries(uid) })) {
      qc.setQueryData<QuranSummary>(
        queryKey,
        (old) => old && change(old, String(queryKey[3])),
        // As old as it was: a changed place does not make the other numbers fresh.
        { updatedAt: q.dataUpdatedAt }
      );
    }
  }

  const onOutbox: OutboxListener = (event) => {
    if (event.op.domain !== QURAN_DOMAIN) return;
    const op = quranOpOf(event.op);
    const uid = event.op.ownerUid;
    if (event.type === 'sent' && op?.kind === 'note') {
      deps
        .queryClient()
        .setQueryData<readonly QuranNote[]>(notes(uid), (old) => old && notesAfter(old, op));
    } else if (event.type === 'sent' && op) {
      changeCopies(uid, (s, day) => summaryAfter(s, day, op));
    }
    reload();
    const tell = awaited.get(event.op.id);
    if (tell) {
      tell(event.type === 'sent' ? 'saved' : 'refused');
    } else if (event.type === 'given_up' && uid === state.owner && !isQuiet(op)) {
      const lastDropped = whyDropped(op, event.state === 'failed');
      publish({ ...state, dropped: state.dropped + 1, lastDropped });
    }
    // A place changes nothing else, unless a summary asked for before it was stored is still on its way (web).
    const reading = () => deps.queryClient().isFetching({ queryKey: summaries(uid) }) > 0;
    if (op?.kind === 'note') outdated.add('notes');
    else if (!isQuiet(op) || (op?.kind === 'resume' && (event.type === 'given_up' || reading()))) {
      outdated.add('summary');
    }
    // Once, after the last of a queue, not after each.
    if (!outbox?.unsent(uid, QURAN_DOMAIN)) {
      outdated.forEach((what) => readAgain(uid, what));
      outdated.clear();
    }
  };

  function start(): Promise<Outbox> {
    starting ??= deps.outbox().then((o) => {
      outbox = o;
      stops.push(deps.subscribeOutbox(onOutbox), deps.subscribeOwner(reload));
      reload();
      return o;
    });
    starting.catch(() => {
      starting = null;
    });
    return starting;
  }

  function sendNow(): void {
    if (resting) clearTimeout(resting);
    resting = null;
    void outbox?.flush();
  }

  /** "Keep session details" was turned off and the server does not know it yet. */
  const detailsTurnedOff = (o: Outbox, uid: string) =>
    o
      .unsentOps(uid, QURAN_DOMAIN)
      .map(quranOpOf)
      .some(
        (op) => op?.kind === 'profile' && 'sessionDetails' in op.body && !op.body.sessionDetails
      );

  /** Resolves to the op id, or null for a guest: Quran numbers need an account, as on the website. `unlessOff` goes in place of
   *  `sets`, except while a "Keep session details" just turned off waits. */
  async function queue(
    build: (uid: string, clock: Clock) => { adds: NewOp } | { sets: KeyedOp; unlessOff?: KeyedOp },
    rest = false
  ): Promise<string | null> {
    const uid = deps.account();
    if (!uid) return null;
    // Built before the outbox opens: the day is the one at the tap.
    const op = build(uid, deps.clock());
    const o = await start();
    let id: string;
    if ('adds' in op) id = o.enqueue(op.adds);
    else id = o.replaceKeyed(op.unlessOff && !detailsTurnedOff(o, uid) ? op.unlessOff : op.sets);
    reload();
    if (rest) {
      if (resting) clearTimeout(resting);
      resting = setTimeout(sendNow, PLACE_REST_MS);
    } else {
      void o.flush();
    }
    return id;
  }

  /** For what cannot be undone, so never queued: sends all that waits first. Throws while something still waits. */
  async function sendAll(): Promise<{ uid: string; o: Outbox }> {
    const uid = deps.account();
    if (!uid) throw new ApiError({ kind: 'signed_out' });
    const o = await start();
    o.retryNow(uid);
    await o.flush();
    if (o.unsent(uid, QURAN_DOMAIN) > 0) throw new ApiError({ kind: 'network' });
    return { uid, o };
  }

  return {
    start,

    /** Āyāt read or heard: each once per reading. `day` is the day they were read, when that is not now. */
    readAyat: (vars: ReadVars, day?: string) =>
      queue((uid, clock) => ({ adds: readOp(uid, vars, day ? { ...clock, today: day } : clock) })),

    /** The reading time so far. The server leaves the details out once it knows they are off; until then the phone does, or
     *  turning them on again before a connection would send what was read while they were off. */
    saveSession: (body: QuranSessionBody) =>
      queue((uid, clock) => ({
        sets: sessionOp(uid, withoutDetails(body), clock),
        unlessOff: sessionOp(uid, body, clock),
      })),

    /** Where a surah was left (āyah 0: nowhere). Never fails: the phone keeps its own copy. */
    setResume: (vars: ResumeVars) =>
      queue((uid, clock) => ({ sets: resumeOp(uid, vars, clock) }), true).catch((e: unknown) => {
        console.error('A Quran place was not queued', errorName(e));
        return null;
      }),

    setProfile: (vars: ProfileVars) =>
      queue((uid, clock) => ({ sets: profileOp(uid, vars, clock) })),

    setBookmark: (vars: BookmarkVars) =>
      queue((uid, clock) => ({ sets: bookmarkOp(uid, vars, clock) })),

    setDuaBookmark: (vars: DuaVars) => queue((uid, clock) => ({ sets: duaOp(uid, vars, clock) })),

    /**
     * The whole note, in place of one still waiting or refused; empty text removes it. Resolves once it is known what became
     * of it (never later than `NOTE_WAIT_MS`), or to null for a guest.
     */
    async saveNote(vars: NoteVars): Promise<NoteFate | null> {
      const uid = deps.account();
      if (!uid) return null;
      const op = noteOp(uid, vars, new Date().toISOString(), deps.clock());
      const o = await start();
      const id = o.replaceKeyed(op);
      o.forgetRefused(uid, QURAN_DOMAIN, op.key);
      reload();
      return new Promise((resolve) => {
        const end = (fate: NoteFate) => {
          clearTimeout(timer);
          awaited.delete(id);
          resolve(fate);
        };
        const timer = setTimeout(() => end('waiting'), NOTE_WAIT_MS);
        awaited.set(id, end);
        void o.flush().then(() => end('waiting'));
      });
    },

    startKhatam: () =>
      queue((uid, clock) => ({ sets: khatamStartOp(uid, new Date().toISOString(), clock) })),

    /**
     * Starts the khatam over. The caller has asked the person first. Needs a connection and is never queued: what waits is
     * sent before it, or reading from before the reset would count towards the new khatam. Throws when it did not happen.
     */
    async resetKhatam(): Promise<void> {
      const { uid } = await sendAll();
      await deps.resetKhatam(uid);
      changeCopies(uid, (s) => ({
        ...s,
        profile: { ...s.profile, currentAyah: 0, khatamStartedAt: null },
        khatamAhead: [],
      }));
      readAgain(uid);
    },

    /**
     * Forgets what past sessions held. The caller has asked the person first. Needs a connection and is never queued: a session
     * that waits is sent before it, or it would arrive afterwards with its details. Throws when it did not happen.
     */
    async clearSessionDetails(): Promise<void> {
      const { uid, o } = await sendAll();
      await deps.clearSessionDetails(uid);
      // Sessions the server refused stay on the phone with what they held.
      for (const { path, key } of o.refusedOps(uid, QURAN_DOMAIN)) {
        if (path === SESSION_PATH && key) o.forgetRefused(uid, QURAN_DOMAIN, key);
      }
    },

    /** Leaving the reader, or the app: the place does not wait for the reading to rest. */
    sendNow,

    get: (): QuranWritesState => state,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      void start().catch((e: unknown) =>
        console.error('Quran writes could not start', errorName(e))
      );
      return () => listeners.delete(listener);
    },

    /** What did not go through since this was last asked: whoever asks tells the person. */
    takeDropped(): Dropped | null {
      const { lastDropped } = state;
      if (state.dropped > 0) publish({ ...state, dropped: 0, lastDropped: null });
      return lastDropped;
    },

    /** For tests. */
    stop(): void {
      if (resting) clearTimeout(resting);
      stops.splice(0).forEach((s) => s());
    },
  };
}

export type QuranWrites = ReturnType<typeof createQuranWrites>;

let shared: QuranWrites | null = null;

/** The app's Quran writes, over the app's one outbox. */
export function quranWrites(): QuranWrites {
  shared ??= createQuranWrites({
    outbox: appOutbox,
    account: queueAccount,
    cacheOwner: getCacheOwner,
    subscribeOwner: subscribeCacheOwner,
    subscribeOutbox: subscribeAppOutbox,
    queryClient: appQueryClient,
    clock: () => ({ today: counterDay(new Date()), timezoneOffset: getUserTimezoneOffset() }),
    resetKhatam,
    clearSessionDetails,
  });
  return shared;
}
