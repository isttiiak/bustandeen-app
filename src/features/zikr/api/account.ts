import { api } from '@/lib/api';
import type { NewOp } from '@/sync/outbox/repo';

import { isValidTarget, type ZikrGoal } from '../logic/goal';

// The account's zikr data (P5-02), as the website reads and writes it: the streak (`GET /api/analytics/streak`,
// web `streak.service.ts getStreak`), the daily goal (`/api/analytics/goal`, web `useGoal` / `useUpdateGoal`)
// and the zikr list (`/api/zikr/types`, web `useZikrTypes`). Reads are lenient: an answer of another shape is
// treated as none, and the phone's copy stands.

export type StreakState = 'active' | 'grace' | 'none' | 'paused';

export interface AccountStreak {
  current: number;
  state: StreakState;
}

const STATES: readonly StreakState[] = ['active', 'grace', 'none', 'paused'];

export function readStreak(value: unknown): AccountStreak | null {
  const s = (value as { streak?: unknown } | null)?.streak as
    { currentStreak?: unknown; state?: unknown } | undefined;
  if (!s || typeof s.currentStreak !== 'number' || !Number.isFinite(s.currentStreak)) return null;
  const state = STATES.includes(s.state as StreakState) ? (s.state as StreakState) : 'none';
  return { current: Math.max(0, Math.floor(s.currentStreak)), state };
}

export function readGoal(value: unknown): ZikrGoal | null {
  const g = (value as { goal?: unknown } | null)?.goal as
    { dailyTarget?: unknown; graceDays?: unknown } | undefined;
  if (!g || typeof g.dailyTarget !== 'number' || !isValidTarget(g.dailyTarget)) return null;
  const grace =
    typeof g.graceDays === 'number' && [0, 1, 2, 3].includes(g.graceDays) ? g.graceDays : 1;
  return { dailyTarget: g.dailyTarget, graceDays: grace };
}

/** The names in the account's zikr list, in its order. Null when the answer has no list. */
export function readTypes(value: unknown): string[] | null {
  const types = (value as { types?: unknown } | null)?.types;
  if (!Array.isArray(types)) return null;
  return types
    .map((t) => (t as { name?: unknown } | null)?.name)
    .filter((n): n is string => typeof n === 'string' && !!n.trim());
}

export async function fetchStreak(
  uid: string,
  today: string,
  timezoneOffset: number
): Promise<AccountStreak | null> {
  return readStreak(
    await api.request('/analytics/streak', { query: { today, timezoneOffset }, asUid: uid })
  );
}

/** The longest streak the account has had, for the profile page; null when the answer does not say. */
export async function fetchBestStreak(
  uid: string,
  today: string,
  timezoneOffset: number
): Promise<number | null> {
  const res = await api.request<{ streak?: { longestStreak?: unknown } } | null>(
    '/analytics/streak',
    { query: { today, timezoneOffset }, asUid: uid }
  );
  const best = res?.streak?.longestStreak;
  return typeof best === 'number' && Number.isFinite(best) ? Math.max(0, Math.floor(best)) : null;
}

export async function fetchGoal(uid: string): Promise<ZikrGoal | null> {
  return readGoal(await api.request('/analytics/goal', { asUid: uid }));
}

export async function fetchTypes(uid: string): Promise<string[] | null> {
  return readTypes(await api.request('/zikr/types', { asUid: uid }));
}

/** Outbox domains: the list (one keyed write per name) and the goal (the latest replaces any unsent one). */
export const ZIKR_LIST_DOMAIN = 'zikr.list';
export const ZIKR_GOAL_DOMAIN = 'zikr.goal';

/** Adding or removing one zikr of the account's list. Keyed by the name, so an add then a remove made while
 *  offline sends only the last (the server treats both as idempotent). The outbox stores a JSON body, so a
 *  DELETE carries `{}` (a `null` would go out as the JSON text "null", which Express's parser refuses). */
export function listOp(uid: string, name: string, add: boolean): NewOp & { key: string } {
  return {
    ownerUid: uid,
    domain: ZIKR_LIST_DOMAIN,
    key: `type:${name.toLowerCase()}`,
    ...(add
      ? { method: 'POST' as const, path: '/zikr/types', body: { name } }
      : { method: 'DELETE' as const, path: `/zikr/types/${encodeURIComponent(name)}`, body: {} }),
  };
}

export function goalOp(uid: string, goal: ZikrGoal): NewOp {
  return {
    ownerUid: uid,
    domain: ZIKR_GOAL_DOMAIN,
    method: 'POST',
    path: '/analytics/goal',
    body: { dailyTarget: goal.dailyTarget, graceDays: goal.graceDays },
  };
}
