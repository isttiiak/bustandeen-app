import { PREF_KEYS, type PrefSource, type PrefStore } from '@/lib/prefs';

import type { Outbox } from './outbox/engine';

// Settings that follow the account between the website and the app (P2-14, web `utils/prefsSync.ts`). Each setting is
// kept on the phone under its web key; here is when it was changed, what is sent, and which side wins: the newer one.
// Keys and values are never logged (CLAUDE.md rule 7).

/** The website's synced settings the app uses. The others are not even stored here (cycle units, travel history). */
export const SYNCED_KEYS = [
  PREF_KEYS.reduceMotion,
  PREF_KEYS.vibration,
  PREF_KEYS.tasbihMode,
  PREF_KEYS.tasbihTarget,
  PREF_KEYS.zikrHidden,
  PREF_KEYS.lang,
  PREF_KEYS.discreetMode,
  PREF_KEYS.calendarFlowers,
  PREF_KEYS.musafir,
  PREF_KEYS.homeSectionsOff,
  PREF_KEYS.tasbihBreakdown,
  PREF_KEYS.salatAutoCount,
  PREF_KEYS.asrMadhab,
  PREF_KEYS.calcMethod,
  PREF_KEYS.calendarLayers,
  PREF_KEYS.calendarGrid,
  PREF_KEYS.calendarWeekStart,
  PREF_KEYS.calendarWeekend,
  PREF_KEYS.calendarShow,
  PREF_KEYS.themeMode,
  PREF_KEYS.quranLast,
  PREF_KEYS.quranView,
  PREF_KEYS.quranArabicSize,
  PREF_KEYS.quranMeaningSize,
  PREF_KEYS.quranTranslitSize,
  PREF_KEYS.quranTafsirSize,
  PREF_KEYS.quranTranslit,
  PREF_KEYS.quranTafsirEdition,
  PREF_KEYS.quranReciter,
  PREF_KEYS.quranSpeed,
  PREF_KEYS.quranListenCounts,
  PREF_KEYS.quranAyahReciter,
  PREF_KEYS.quranAutoPlay,
  PREF_KEYS.quranAutoNext,
] as const;

const SYNCED: ReadonlySet<string> = new Set(SYNCED_KEYS);
/** Chosen on the website only: taken, never sent. */
const TAKE_ONLY: ReadonlySet<string> = new Set([PREF_KEYS.musafir]);
/** They say something about the person, so they leave the phone with the account. */
const PERSONAL: readonly string[] = [
  PREF_KEYS.discreetMode,
  PREF_KEYS.calendarFlowers,
  PREF_KEYS.musafir,
  // Kept on this phone only, but it is hers and not the next person's.
  PREF_KEYS.fertileDays,
];

/** The journey as this phone keeps it: only what "Auto-mark prayers" needs, never where the person is going or for how
 *  long. Always an entry, so that no journey is known apart from settings not read yet. */
function journeyOf(entry: PrefEntry | undefined): PrefEntry {
  let v: Record<string, unknown> = { active: false };
  try {
    const p = JSON.parse(entry?.v ?? 'null') as Record<string, unknown> | null;
    if (p?.active === true) {
      v = { active: true, startedAt: p.startedAt, startAfter: p.startAfter, school: p.school };
    }
  } catch {
    // Not readable: no journey, as on the website.
  }
  return { v: JSON.stringify(v), t: Math.max(entry?.t ?? 0, UNSTAMPED) };
}

export interface PrefEntry {
  v: string;
  t: number;
}
export type PrefsMap = Record<string, PrefEntry>;

export const PREFS_DOMAIN = 'prefs';
/** A value nobody chose while signed in: older than any real change (web `LEGACY_TS`). */
const UNSTAMPED = 1;
/** The time of a setting the server sent in a form this version cannot read (`api/prefs.ts`). */
const UNREADABLE = 0;
const PUSH_DELAY_MS = 1200;
/** On return to the app, as the website on focus. */
const AGAIN_MS = 30_000;
/** Older than this, a read that depends on a setting asks for them again (`fresh`). */
const FRESH_MS = 60_000;
/** How long such a read waits for the server to confirm the sign-in (a cold start). */
const CONFIRM_MS = 4000;
/** The server refuses a longer value. */
export const MAX_VALUE = 4000;
/** Whose settings these were, once that account is deleted: the next account still starts from its own. */
export const DELETED_ACCOUNT = 'deleted';

export interface PrefsSyncDeps {
  store: PrefStore;
  outbox: () => Promise<Outbox>;
  /** The account signed in, confirmed or not; null for a guest, undefined until Firebase has answered. */
  signedIn: () => string | null | undefined;
  /** The account the server confirmed: only its settings are read. */
  account: () => string | null;
  fetch: (uid: string) => Promise<PrefsMap>;
  now: () => number;
  /** The app is on screen: its settings cannot change on this phone's browser meanwhile. */
  inFront: () => boolean;
  /** Runs `fn` as the app, not the person (`asApp`). */
  asApp: (fn: () => void) => void;
  /** These settings have other values now: show them. */
  onChanged: (keys: ReadonlySet<string>) => void;
}

export function createPrefsSync(deps: PrefsSyncDeps) {
  const { store } = deps;
  const dirty = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: { uid: string; at: number } | null = null;
  /** The app was left since the settings were last asked for: they may have changed on the website. */
  let away = false;
  let running: { uid: string; run: Promise<void> } | null = null;

  const readTs = (): Record<string, number> => {
    try {
      const v = JSON.parse(store.getString(PREF_KEYS.prefsTs) ?? '{}') as unknown;
      return v && typeof v === 'object' ? (v as Record<string, number>) : {};
    } catch {
      return {};
    }
  };
  const writeTs = (ts: Record<string, number>) =>
    store.setString(PREF_KEYS.prefsTs, JSON.stringify(ts));

  /** Another account on this phone starts from its own settings, not from the last one's (web `isolateAccount`). */
  function adopt(uid: string): void {
    const before = store.getString(PREF_KEYS.prefsUid);
    if (before === uid) return;
    if (before) {
      const had = new Set<string>(SYNCED_KEYS.filter((k) => store.getString(k) !== undefined));
      dirty.clear();
      deps.asApp(() => had.forEach((k) => store.remove(k)));
      store.remove(PREF_KEYS.prefsTs);
      deps.onChanged(had);
    }
    store.setString(PREF_KEYS.prefsUid, uid);
  }

  async function queue(uid: string, prefs: PrefsMap): Promise<void> {
    if (!Object.keys(prefs).length || deps.signedIn() !== uid) return;
    const outbox = await deps.outbox();
    outbox.replaceKeyed(
      {
        ownerUid: uid,
        domain: PREFS_DOMAIN,
        method: 'PUT',
        path: '/user/prefs',
        body: { prefs },
        key: PREFS_DOMAIN,
      },
      // One waiting write per account: it keeps the settings changed before.
      (earlier) => ({ prefs: { ...(earlier as { prefs: PrefsMap }).prefs, ...prefs } })
    );
    void outbox.flush();
  }

  /** Queues the changes made since the last time, without waiting for the delay. */
  async function queueNow(): Promise<void> {
    clearTimeout(timer);
    const uid = deps.signedIn();
    if (!uid || !dirty.size) return;
    const ts = readTs();
    const prefs: PrefsMap = {};
    for (const k of dirty) {
      const v = store.getString(k);
      if (v !== undefined && v.length <= MAX_VALUE) prefs[k] = { v, t: ts[k] ?? deps.now() };
    }
    dirty.clear();
    try {
      await queue(uid, prefs);
    } catch (e) {
      // The time is saved, so the next sync sends them.
      console.error('Settings not queued', e instanceof Error ? e.name : 'unknown');
    }
  }

  /** A saved preference changed (`subscribePrefs`). */
  function changed(key: string, by: PrefSource): void {
    if (by === 'app' || !SYNCED.has(key) || TAKE_ONLY.has(key)) return;
    const uid = deps.signedIn();
    const ts = readTs();
    if (uid === null) {
      // A guest's choice is this phone's: the account's own wins at sign-in.
      if (key in ts) {
        delete ts[key];
        writeTs(ts);
      }
      return;
    }
    // Later than what it replaces, also on a phone whose clock is behind.
    ts[key] = Math.max(Math.round(deps.now()), (ts[key] ?? 0) + 1);
    writeTs(ts);
    if (!uid) return;
    dirty.add(key);
    clearTimeout(timer);
    timer = setTimeout(() => void queueNow(), PUSH_DELAY_MS);
  }

  /** Reads the account's settings; per setting the newer side wins, and what is newer here is sent. */
  async function merge(uid: string): Promise<void> {
    let server: PrefsMap;
    // One read in the background says nothing about what is changed until the return.
    if (deps.inFront()) away = false;
    try {
      const all = await deps.fetch(uid);
      server = { ...all, [PREF_KEYS.musafir]: journeyOf(all[PREF_KEYS.musafir]) };
    } catch {
      last = null; // not fresh any more, whatever was read before
      return; // offline or refused: the phone's settings stand, the next return to the app tries again
    }
    if (deps.account() !== uid) return;
    const waiting: PrefsMap = {};
    try {
      for (const op of (await deps.outbox()).unsentOps(uid, PREFS_DOMAIN)) {
        Object.assign(waiting, (JSON.parse(op.body) as { prefs: PrefsMap }).prefs);
      }
    } catch {
      // No database: nothing can be waiting in it.
    }
    if (deps.account() !== uid) return;

    const ts = readTs();
    const send: PrefsMap = {};
    const pulled = new Map<string, string>();
    for (const key of SYNCED_KEYS) {
      const local = store.getString(key);
      const localT = local === undefined ? 0 : (ts[key] ?? UNSTAMPED);
      const remote = server[key];
      const mine = waiting[key];
      // A choice that left the phone at sign-out before it was sent: it is still the newest.
      if (mine && local === undefined && (!remote || mine.t > remote.t)) {
        pulled.set(key, mine.v);
        ts[key] = mine.t;
        continue;
      }
      if (remote && remote.v === local) {
        // The same on both sides: the server's time counts (it cuts off one from a clock that is ahead).
        ts[key] = remote.t;
      } else if (remote && remote.t > localT) {
        pulled.set(key, remote.v);
        ts[key] = remote.t;
      } else if (key === PREF_KEYS.discreetMode && remote?.t === UNREADABLE) {
        // She chose something on the website that cannot be read here: not overwritten by an older choice.
      } else if (local !== undefined && !TAKE_ONLY.has(key) && (!remote || localT > remote.t)) {
        if (waiting[key]?.t !== localT && local.length <= MAX_VALUE) {
          send[key] = { v: local, t: localT };
        }
        ts[key] = localT;
      }
    }
    deps.asApp(() => pulled.forEach((v, k) => store.setString(k, v)));
    writeTs(ts);
    last = { uid, at: deps.now() };
    if (pulled.size) deps.onChanged(new Set(pulled.keys()));
    try {
      await queue(uid, send);
    } catch (e) {
      console.error('Settings not queued', e instanceof Error ? e.name : 'unknown');
    }
  }

  function sync(): Promise<void> {
    const uid = deps.account();
    if (!uid) return Promise.resolve();
    if (running?.uid === uid) return running.run;
    const mine = { uid, run: Promise.resolve() };
    running = mine;
    mine.run = merge(uid).finally(() => {
      if (running === mine) running = null;
    });
    return mine.run;
  }

  const isFresh = (uid: string) =>
    !away && last?.uid === uid && Math.abs(deps.now() - last.at) < FRESH_MS;

  /** The account is confirmed, or becomes so in a moment. */
  const waiters: (() => void)[] = [];
  async function isConfirmed(uid: string): Promise<boolean> {
    if (deps.account() !== uid && deps.signedIn() === uid) {
      await new Promise<void>((done) => {
        const timer = setTimeout(done, CONFIRM_MS);
        waiters.push(() => {
          clearTimeout(timer);
          done();
        });
      });
    }
    return deps.account() === uid;
  }

  /** The settings of `uid` as they are now, read first when they may be old. False when that did not work. */
  async function fresh(uid: string): Promise<boolean> {
    if (!deps.inFront() || !(await isConfirmed(uid))) return false;
    if (isFresh(uid)) return true;
    adopt(uid);
    await sync();
    return deps.account() === uid && isFresh(uid);
  }

  let confirmed: string | null = null;
  return {
    changed,
    queueNow,
    sync,
    fresh,
    /** The app was left. */
    onLeave(): void {
      away = true;
    },
    /** The sign-in changed. */
    onAuth(): void {
      const uid = deps.signedIn();
      if (uid === undefined) return;
      if (uid) adopt(uid);
      else {
        dirty.clear();
        // Also when the session ended on its own.
        deps.asApp(() => PERSONAL.forEach((k) => store.remove(k)));
      }
      const now = deps.account();
      if (now && now !== confirmed) void sync();
      confirmed = now;
      if (now || !uid) waiters.splice(0).forEach((done) => done());
    },
    /** Back in front: what changed on the website shows, at most every 30 s. */
    onReturn(): void {
      if (last && last.uid === deps.account() && deps.now() - last.at < AGAIN_MS) return;
      void sync();
    },
    /** The next `onAuth` starts afresh. */
    stop(): void {
      clearTimeout(timer);
      confirmed = null;
    },
  };
}

export type PrefsSync = ReturnType<typeof createPrefsSync>;
