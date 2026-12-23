import { PREF_KEYS, type PrefStore } from '@/lib/prefs';
import type { Outbox } from '@/sync/outbox/engine';

import {
  goalOp,
  listOp,
  ZIKR_GOAL_DOMAIN,
  ZIKR_LIST_DOMAIN,
  type AccountStreak,
} from './api/account';
import { isKnownZikr, isPredefined, sameZikrName } from './content';
import type { SyncClock } from './data/sync';
import { DEFAULT_GOAL, parseGoal, type ZikrGoal } from './logic/goal';
import { parseNames } from './logic/list';
import type { AccountEdit, AccountZikr } from './store';

// The account's zikr list, goal and streak (P5-02), so the app and the website show the same. Reads come from
// the server; the person's changes go through the outbox. While a change is still on its way, the phone's copy
// of that part is the newer one and stays (as salat and the Hijri setting do).
//
// Once per phone, the list and goal kept on it before P5-02 (when they were never sent) go to the first account
// that signs in: added zikr the account lacks are added, and the goal only if the account still has the
// server's default. Nothing the account already has is overwritten.

export interface ZikrAccountDeps {
  store: {
    applyAccount: (uid: string, data: Partial<Omit<AccountZikr, 'uid'>>) => void;
    accountData: () => AccountZikr | null;
  };
  outbox: () => Promise<Outbox>;
  /** The account confirmed by the server: what is read and applied. */
  account: () => string | null;
  /** The account signed in, confirmed or not: whose changes are kept (they are sent once it is confirmed). */
  queueAccount: () => string | null;
  clock: () => SyncClock;
  prefs: PrefStore;
  fetchTypes: (uid: string) => Promise<string[] | null>;
  fetchGoal: (uid: string) => Promise<ZikrGoal | null>;
  fetchStreak: (uid: string, today: string, offset: number) => Promise<AccountStreak | null>;
}

const sameGoal = (a: ZikrGoal, b: ZikrGoal) =>
  a.dailyTarget === b.dailyTarget && a.graceDays === b.graceDays;

const has = (list: readonly string[], name: string) => list.some((n) => sameZikrName(n, name));

export function createZikrAccount(deps: ZikrAccountDeps) {
  async function queue(uid: string, build: (o: Outbox) => void): Promise<void> {
    if (deps.queueAccount() !== uid) return;
    const o = await deps.outbox();
    build(o);
    void o.flush();
  }

  /** Sends one change the person made (store `onAccountEdit`). */
  function send(edit: AccountEdit): Promise<void> {
    return queue(edit.uid, (o) => {
      if (edit.kind === 'goal') o.replace(goalOp(edit.uid, edit.goal));
      else o.replaceKeyed(listOp(edit.uid, edit.name, edit.kind === 'add'));
    }).catch((e: unknown) =>
      console.error('Zikr account change not queued', e instanceof Error ? e.name : 'unknown')
    );
  }

  /** The phone's list and goal from before P5-02, moved once into the account. Returns what the account
   *  should show for them now, or null when there was nothing to move. */
  async function moveOnce(
    uid: string,
    serverTypes: readonly string[],
    serverGoal: ZikrGoal
  ): Promise<{ added: string[]; goal: ZikrGoal } | null> {
    if (deps.prefs.getString(PREF_KEYS.zikrListMoved) === '1') return null;
    const local = parseNames(deps.prefs.getString(PREF_KEYS.zikrAdded)).filter(
      (n) => isKnownZikr(n) && !isPredefined(n)
    );
    const toAdd = local.filter((n) => !has(serverTypes, n));
    const goalRaw = deps.prefs.getString(PREF_KEYS.zikrGoal);
    const localGoal = goalRaw ? parseGoal(goalRaw) : null;
    const moveGoal =
      !!localGoal && sameGoal(serverGoal, DEFAULT_GOAL) && !sameGoal(localGoal, DEFAULT_GOAL);
    await queue(uid, (o) => {
      for (const name of toAdd) o.replaceKeyed(listOp(uid, name, true));
      if (moveGoal && localGoal) o.replace(goalOp(uid, localGoal));
    });
    deps.prefs.setString(PREF_KEYS.zikrListMoved, '1');
    if (!toAdd.length && !moveGoal) return null;
    return {
      added: [...serverTypes, ...toAdd],
      goal: moveGoal && localGoal ? localGoal : serverGoal,
    };
  }

  /** Reads the account's list and goal, and applies what has no change of the phone's still on its way. */
  async function refresh(): Promise<void> {
    const uid = deps.account();
    if (!uid) return;
    let types: string[] | null;
    let goal: ZikrGoal | null;
    try {
      [types, goal] = await Promise.all([deps.fetchTypes(uid), deps.fetchGoal(uid)]);
    } catch {
      return; // offline or refused: the phone's copy stands
    }
    if (deps.account() !== uid || !types || !goal) return;
    const moved = await moveOnce(uid, types, goal);
    if (moved) {
      deps.store.applyAccount(uid, moved);
      return;
    }
    const o = await deps.outbox();
    deps.store.applyAccount(uid, {
      ...(o.unsent(uid, ZIKR_LIST_DOMAIN) === 0 ? { added: types } : null),
      ...(o.unsent(uid, ZIKR_GOAL_DOMAIN) === 0 ? { goal } : null),
    });
  }

  /** Reads the account's streak (after counts were sent, and at sign-in). */
  async function refreshStreak(): Promise<void> {
    const uid = deps.account();
    if (!uid) return;
    const { today, timezoneOffset } = deps.clock();
    let streak: AccountStreak | null;
    try {
      streak = await deps.fetchStreak(uid, today, timezoneOffset);
    } catch {
      return;
    }
    if (streak && deps.account() === uid) deps.store.applyAccount(uid, { streak });
  }

  return { send, refresh, refreshStreak };
}

export type ZikrAccount = ReturnType<typeof createZikrAccount>;

/** True for a write of the account's zikr list or goal: once it is sent or refused, read the account again. */
export const isAccountZikrDomain = (domain: string) =>
  domain === ZIKR_LIST_DOMAIN || domain === ZIKR_GOAL_DOMAIN;
