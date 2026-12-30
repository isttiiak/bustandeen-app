import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { ownActions } from '@/features/moments/ownActions';
import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';
import { getCacheOwner } from '@/lib/query';

import type { AccountStreak } from './api/account';
import { DEFAULT_ZIKR, isPredefined } from './content';
import { createZikrRepo, LOCAL_OWNER, type SqlRunner, type ZikrRepo } from './data/repo';
import { addDays, zikrToday } from './logic/day';
import { DEFAULT_GOAL, parseGoal, reachesGoal, type ZikrGoal } from './logic/goal';
import { addZikr, inList, myList, parseNames, removeZikr, type ListState } from './logic/list';
import { zikrStreak } from './logic/streak';
import { clampTarget, parseStoredTarget } from './logic/target';

// Zikr state for the counter screen and the Home card. The encrypted database is the source of truth;
// this keeps today's rows in memory so a tap never waits on a read. Small external store (no new
// dependency): `useSyncExternalStore`, like the language store.

export interface ZikrCounts {
  /** Recorded today (Home card, streak). */
  count: number;
  /** The counter on screen (Reset sets it to 0). */
  shown: number;
}

export interface ZikrSnapshot {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** The day the rows belong to (see logic/day.ts). */
  day: string;
  rows: Readonly<Record<string, ZikrCounts>>;
  /** Today's total of all zikr. */
  todayTotal: number;
  streak: number;
  selected: string;
  /** The web's "tasbih mode". */
  targetOn: boolean;
  target: number;
  /** Daily goal and grace days for the streak and the goal moment: the account's when signed in (P5-02). */
  goal: ZikrGoal;
  /** The user's zikr list, in order (built-in, then added from the library). */
  list: readonly string[];
}

export interface ZikrStoreDeps {
  open: () => Promise<SqlRunner>;
  now: () => number;
  prefs: PrefStore;
}

const EMPTY: ZikrCounts = { count: 0, shown: 0 };

/** The signed-in account's zikr data as last read (P5-02): its added zikr, its goal and its streak. */
export interface AccountZikr {
  uid: string;
  added: readonly string[];
  goal: ZikrGoal;
  streak: AccountStreak | null;
}

/** A change the person made to the account's list or goal, to be sent (features/zikr/account.ts). */
export type AccountEdit =
  | { kind: 'add' | 'remove'; uid: string; name: string }
  | { kind: 'goal'; uid: string; goal: ZikrGoal };

/** The cached data of `uid`, or an empty start until the server answers (features/zikr/account.ts). */
export function accountZikrFor(raw: string | undefined, uid: string): AccountZikr {
  return readAccountZikr(raw, uid) ?? { uid, added: [], goal: DEFAULT_GOAL, streak: null };
}

export function readAccountZikr(raw: string | undefined, uid: string): AccountZikr | null {
  try {
    const v = JSON.parse(raw ?? '') as Partial<AccountZikr>;
    if (v.uid !== uid) return null;
    return {
      uid,
      added: parseNames(JSON.stringify(v.added ?? [])),
      goal: parseGoal(JSON.stringify(v.goal ?? {})),
      streak:
        v.streak && typeof v.streak.current === 'number'
          ? { current: v.streak.current, state: v.streak.state ?? 'none' }
          : null,
    };
  } catch {
    return null;
  }
}

export function createZikrStore(deps: ZikrStoreDeps) {
  const listeners = new Set<() => void>();
  const countedListeners = new Set<() => void>();
  const goalListeners = new Set<(day: string) => void>();
  let db: SqlRunner | null = null;
  let repo: ZikrRepo | null = null;
  // Firebase answers a moment after the app starts. Taps made before that belong to the account that was
  // signed in last, never to the guest.
  let owner = deps.prefs.getString(PREF_KEYS.zikrOwner) ?? LOCAL_OWNER;
  let opening: Promise<void> | null = null;
  let totals = new Map<string, number>();
  const editListeners = new Set<(edit: AccountEdit) => void>();
  /** The account's data while its counts are shown; null for a guest (the phone's own list and goal). */
  let account: AccountZikr | null =
    owner === LOCAL_OWNER
      ? null
      : accountZikrFor(deps.prefs.getString(PREF_KEYS.zikrAccount), owner);

  let listState: ListState = {
    hidden: parseNames(deps.prefs.getString(PREF_KEYS.zikrHidden)),
    added: parseNames(deps.prefs.getString(PREF_KEYS.zikrAdded)),
  };
  /** The list as shown: hidden built-ins from this phone, added zikr from the account when signed in. */
  const shownState = (): ListState =>
    account ? { hidden: listState.hidden, added: account.added } : listState;
  const localGoal = () => parseGoal(deps.prefs.getString(PREF_KEYS.zikrGoal));
  const storedSelected = deps.prefs.getString(PREF_KEYS.zikrSelected);
  const initialList = myList(shownState());
  let snap: ZikrSnapshot = {
    status: 'idle',
    day: zikrToday(new Date(deps.now())),
    rows: {},
    todayTotal: 0,
    streak: 0,
    selected:
      storedSelected && inList(shownState(), storedSelected)
        ? storedSelected
        : (initialList[0] ?? DEFAULT_ZIKR),
    targetOn: deps.prefs.getString(PREF_KEYS.tasbihMode) === '1',
    target: parseStoredTarget(deps.prefs.getString(PREF_KEYS.tasbihTarget)),
    goal: account?.goal ?? localGoal(),
    list: initialList,
  };

  const emit = (next: Partial<ZikrSnapshot>) => {
    snap = { ...snap, ...next };
    listeners.forEach((l) => l());
  };

  /** The account's streak when signed in (the server's, with pause and grace); else the phone's own count. */
  const streakNow = (day: string, goal: ZikrGoal = snap.goal) =>
    account?.streak
      ? account.streak.current
      : zikrStreak(totals, day, goal.dailyTarget, goal.graceDays);

  const saveAccount = () => {
    if (account) deps.prefs.setString(PREF_KEYS.zikrAccount, JSON.stringify(account));
  };

  /** Shows the list, goal and streak of the current owner. */
  const showOwnerData = () => {
    const list = myList(shownState());
    const goal = account?.goal ?? localGoal();
    const selected = inList(shownState(), snap.selected)
      ? snap.selected
      : (list[0] ?? DEFAULT_ZIKR);
    emit({ list, goal, selected });
    emit({ streak: streakNow(snap.day, goal) });
  };

  const derive = (day: string, rows: Record<string, ZikrCounts>) => {
    const todayTotal = Object.values(rows).reduce((sum, r) => sum + r.count, 0);
    totals.set(day, todayTotal);
    return { todayTotal, streak: streakNow(day) };
  };

  /** Re-reads today (and the history the streak needs) from the database. */
  const load = () => {
    if (!repo) return;
    const day = zikrToday(new Date(deps.now()));
    const rows: Record<string, ZikrCounts> = {};
    for (const r of repo.day(day)) rows[r.zikrType] = { count: r.count, shown: r.shown };
    totals = repo.totals(addDays(day, -366));
    emit({ status: 'ready', day, rows, ...derive(day, rows) });
  };

  /** A new day began since the last read: switch to it. True when it did. */
  const rollOver = (): boolean => {
    if (!repo || zikrToday(new Date(deps.now())) === snap.day) return false;
    load();
    return true;
  };

  /** Saves a list change: hidden built-ins on the phone; added zikr to the account (and sent) or the phone. */
  const saveList = (next: ListState, changed: string, add: boolean) => {
    listState = { ...listState, hidden: next.hidden };
    deps.prefs.setString(PREF_KEYS.zikrHidden, JSON.stringify(next.hidden));
    if (account) {
      account = { ...account, added: next.added };
      saveAccount();
      if (!isPredefined(changed)) {
        const edit: AccountEdit = { kind: add ? 'add' : 'remove', uid: account.uid, name: changed };
        editListeners.forEach((l) => l(edit));
      }
    } else {
      listState = next;
      deps.prefs.setString(PREF_KEYS.zikrAdded, JSON.stringify(next.added));
    }
    emit({ list: myList(shownState()) });
  };

  const write = (type: string, counts: ZikrCounts) => {
    const rows = { ...snap.rows, [type]: counts };
    emit({ rows, ...derive(snap.day, rows) });
  };

  /** After counts of the person's own were saved. */
  const counted = (before: number) => {
    countedListeners.forEach((l) => l());
    if (reachesGoal(before, snap.todayTotal, snap.goal.dailyTarget)) {
      goalListeners.forEach((l) => l(snap.day));
    }
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => snap,

    /** Opens the database once. Safe to call from every screen that shows zikr. */
    start(): Promise<void> {
      opening ??= (async () => {
        emit({ status: 'loading' });
        try {
          db = await deps.open();
          repo = createZikrRepo(db, owner);
          load();
        } catch (e) {
          console.error(
            'Zikr storage could not be opened',
            e instanceof Error ? e.name : 'unknown'
          );
          emit({ status: 'error' });
        }
      })();
      return opening;
    },

    /** Whose counts are shown and written from now on (null = guest). */
    setOwner(uid: string | null): void {
      const next = uid ?? LOCAL_OWNER;
      if (next === owner) return;
      owner = next;
      if (uid) deps.prefs.setString(PREF_KEYS.zikrOwner, uid);
      else deps.prefs.remove(PREF_KEYS.zikrOwner);
      account = uid ? accountZikrFor(deps.prefs.getString(PREF_KEYS.zikrAccount), uid) : null;
      showOwnerData();
      if (!db) return;
      repo = createZikrRepo(db, owner);
      load();
    },

    /**
     * The account's data as the server gave it (features/zikr/account.ts). Applies only while that account's
     * counts are shown; a part left out keeps the phone's copy (a change of it is still on its way).
     */
    applyAccount(uid: string, data: Partial<Omit<AccountZikr, 'uid'>>): void {
      if (owner !== uid) return;
      account = {
        uid,
        added: data.added ?? account?.added ?? [],
        goal: data.goal ?? account?.goal ?? localGoal(),
        streak: data.streak !== undefined ? data.streak : (account?.streak ?? null),
      };
      saveAccount();
      showOwnerData();
    },

    /** The account's data shown now, or null for a guest. */
    accountData: (): AccountZikr | null => account,

    /** The person changed the account's list or goal. Returns the unsubscribe. */
    onAccountEdit(listener: (edit: AccountEdit) => void): () => void {
      editListeners.add(listener);
      return () => void editListeners.delete(listener);
    },

    /** Re-reads the hidden zikr and the target after settings sync changed them. */
    reloadPrefs(): void {
      listState = { ...listState, hidden: parseNames(deps.prefs.getString(PREF_KEYS.zikrHidden)) };
      emit({
        targetOn: deps.prefs.getString(PREF_KEYS.tasbihMode) === '1',
        target: parseStoredTarget(deps.prefs.getString(PREF_KEYS.tasbihTarget)),
      });
      showOwnerData();
    },

    /** Re-reads the counts after sync changed them. */
    reload(): void {
      load();
    },

    /** Called after each tap or undo that was saved. */
    onCounted(listener: () => void): () => void {
      countedListeners.add(listener);
      return () => void countedListeners.delete(listener);
    },

    /** Called when the person's own counting reaches the day's goal, never for counts that came with sync. */
    onGoal(listener: (day: string) => void): () => void {
      goalListeners.add(listener);
      return () => void goalListeners.delete(listener);
    },

    /** Checks for a new day (screen focus, app back in front). */
    refreshDay(): boolean {
      return rollOver();
    },

    /** One tap. Returns the counter on screen after it, or null when nothing could be saved. */
    increment(): number | null {
      if (!repo) return null;
      rollOver();
      const type = snap.selected;
      repo.increment(snap.day, type, deps.now());
      const cur = snap.rows[type] ?? EMPTY;
      const next = { count: cur.count + 1, shown: cur.shown + 1 };
      const before = snap.todayTotal;
      write(type, next);
      counted(before);
      return next.shown;
    },

    /** One less on the counter on screen (never below 0). True when something changed. */
    /**
     * Adds (or with negative amounts takes back) counts without a tap, as the salat tasbih tick does (web
     * `addCounts`). They land on the counter day of this moment. Answers that day, or null if nothing changed.
     */
    async addCounts(entries: Record<string, number>): Promise<string | null> {
      await this.start();
      if (!repo) return null;
      rollOver();
      const rows = { ...snap.rows };
      let changed = false;
      for (const [type, delta] of Object.entries(entries)) {
        if (!delta) continue;
        const applied = repo.add(snap.day, type, delta, deps.now());
        if (!applied) continue;
        const cur = rows[type] ?? EMPTY;
        rows[type] = { count: cur.count + applied, shown: Math.max(0, cur.shown + applied) };
        changed = true;
      }
      if (!changed) return null;
      const before = snap.todayTotal;
      emit({ rows, ...derive(snap.day, rows) });
      counted(before);
      return snap.day;
    },

    undo(): boolean {
      if (!repo) return false;
      rollOver();
      const type = snap.selected;
      if (!repo.undo(snap.day, type, deps.now())) return false;
      const cur = snap.rows[type] ?? EMPTY;
      write(type, { count: Math.max(0, cur.count - 1), shown: Math.max(0, cur.shown - 1) });
      countedListeners.forEach((l) => l());
      return true;
    },

    /** The counter on screen back to 0; today's count stays (owner, Q2). */
    reset(): void {
      if (!repo) return;
      rollOver();
      const type = snap.selected;
      repo.reset(snap.day, type, deps.now());
      write(type, { ...(snap.rows[type] ?? EMPTY), shown: 0 });
    },

    select(type: string): void {
      if (!inList(shownState(), type) || type === snap.selected) return;
      deps.prefs.setString(PREF_KEYS.zikrSelected, type);
      emit({ selected: type });
    },

    /** Adds a zikr from the library (or brings back a removed built-in). True when the list changed. */
    addToList(name: string): boolean {
      const cur = shownState();
      const next = addZikr(cur, name);
      if (next === cur) return false;
      saveList(next, name, true);
      return true;
    },

    /** Removes a zikr from the list (its counts stay). Core zikr cannot be removed. */
    removeFromList(name: string): boolean {
      const cur = shownState();
      const next = removeZikr(cur, name);
      if (next === cur) return false;
      saveList(next, name, false);
      if (!inList(next, snap.selected)) {
        const first = snap.list[0] ?? DEFAULT_ZIKR;
        deps.prefs.setString(PREF_KEYS.zikrSelected, first);
        emit({ selected: first });
      }
      return true;
    },

    /** Saves the daily goal and grace days; the streak follows at once. */
    setGoal(goal: ZikrGoal): void {
      const next = parseGoal(JSON.stringify(goal));
      if (account) {
        account = { ...account, goal: next };
        saveAccount();
        const edit: AccountEdit = { kind: 'goal', uid: account.uid, goal: next };
        editListeners.forEach((l) => l(edit));
      } else {
        deps.prefs.setString(PREF_KEYS.zikrGoal, JSON.stringify(next));
      }
      emit({ goal: next, streak: streakNow(snap.day, next) });
    },

    /** `null` turns the target off; a number turns it on (clamped to 1..1000 like the web). */
    setTarget(target: number | null): void {
      if (target === null) {
        deps.prefs.setString(PREF_KEYS.tasbihMode, '0');
        emit({ targetOn: false });
        return;
      }
      const t = clampTarget(target);
      deps.prefs.setString(PREF_KEYS.tasbihMode, '1');
      deps.prefs.setString(PREF_KEYS.tasbihTarget, String(t));
      emit({ targetOn: true, target: t });
    },
  };
}

export type ZikrStore = ReturnType<typeof createZikrStore>;

let shared: ZikrStore | null = null;

/** The app's zikr store. The database adapter loads on first use, so tests that never call this
 *  do not need the native SQLite module. */
export function zikrStore(): ZikrStore {
  if (shared) return shared;
  const store = createZikrStore({
    open: () => {
      // Loaded on first use so unit tests of the store never load the native SQLite module.
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy native module, see above
      const { openZikrDatabase } = require('./data/sqlite') as typeof import('./data/sqlite');
      return openZikrDatabase();
    },
    now: () => Date.now(),
    prefs: prefStore,
  });
  // For the small lights on Home.
  store.onCounted(() => void ownActions.note('zikr'));
  store.onGoal((day) => ownActions.goalReached('zikr', getCacheOwner(), day));
  shared = store;
  return store;
}

/** Today's zikr state; opens the database on first use and follows a new day when the app returns. */
export function useZikr(store: ZikrStore = zikrStore()): ZikrSnapshot {
  useEffect(() => {
    void store.start();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') store.refreshDay();
    });
    return () => sub.remove();
  }, [store]);
  return useSyncExternalStore(store.subscribe, store.get);
}

/** The counts of one zikr today. */
export function countsOf(snap: ZikrSnapshot, type: string): ZikrCounts {
  return snap.rows[type] ?? EMPTY;
}
