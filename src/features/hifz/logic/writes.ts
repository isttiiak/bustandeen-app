import { getSurah, type AyahSpot } from '@/content/quran/text';
import { ayahAt, ayahIndex, TOTAL_AYAT } from '@/features/quran/logic/ayahRanges';
import type { Clock, KeyedOp } from '@/features/quran/logic/writes';
import type { NewOp, OutboxOp } from '@/sync/outbox/repo';

import type { HifzDay, HifzResult, HifzTargets } from '../types';

// Hifz writes as outbox ops (web `hooks/useHifz.ts`). Adding and reviewing are their own ops, sent in order, and the server
// drops a repeat by the op id; the targets are set, so the last ones queued are the ones sent. When an āyah is due again is
// worked out by the server only: here a reviewed āyah just leaves today's list.

export const HIFZ_DOMAIN = 'hifz';
export const NEXT_PATH = '/hifz/next';
export const ENTRIES_PATH = '/hifz/entries';
export const REVIEW_PATH = '/hifz/review';
export const PROFILE_PATH = '/hifz/profile';

export const NEW_TARGET_MAX = 200;
export const REVISION_TARGET_MAX = 1000;

type Dated = AyahSpot & { date: string };

export type HifzOp =
  /** The server picks the āyah itself; the one the person read is there for the screen. */
  | { kind: 'next'; body: Dated }
  | { kind: 'add'; body: Dated }
  | { kind: 'remove'; body: AyahSpot }
  | { kind: 'review'; body: Dated & { result: HifzResult } }
  | { kind: 'targets'; body: HifzTargets };

const opOf = (
  ownerUid: string,
  method: NewOp['method'],
  path: string,
  body: object,
  { today, timezoneOffset }: Clock
): NewOp => ({
  ownerUid,
  domain: HIFZ_DOMAIN,
  method,
  path,
  body: { ...body, timezoneOffset },
  trackingDay: today,
});

/** A bug in the caller, never a person's input: the server would refuse it for good. */
function real({ surah, ayah }: AyahSpot): AyahSpot {
  if (!Number.isInteger(ayah) || ayah < 1 || ayah > (getSurah(surah)?.ayahs ?? 0)) {
    throw new Error('A hifz write names an āyah that does not exist');
  }
  return { surah, ayah };
}

export const addOp = (uid: string, spot: AyahSpot, how: 'next' | 'manual', clock: Clock): NewOp =>
  opOf(
    uid,
    'POST',
    how === 'next' ? NEXT_PATH : ENTRIES_PATH,
    { ...real(spot), date: clock.today },
    clock
  );

export const removeOp = (uid: string, spot: AyahSpot, clock: Clock): NewOp =>
  opOf(uid, 'DELETE', ENTRIES_PATH, real(spot), clock);

export const reviewOp = (uid: string, spot: AyahSpot, result: HifzResult, clock: Clock): NewOp =>
  opOf(uid, 'POST', REVIEW_PATH, { ...real(spot), result, date: clock.today }, clock);

export const targetsOp = (uid: string, targets: HifzTargets, clock: Clock): KeyedOp => ({
  ...opOf(uid, 'PATCH', PROFILE_PATH, targets, clock),
  key: 'hifz:targets',
});

function kindOf({ method, path }: Pick<OutboxOp, 'method' | 'path'>): HifzOp['kind'] | null {
  switch (path) {
    case NEXT_PATH:
      return 'next';
    case ENTRIES_PATH:
      return method === 'DELETE' ? 'remove' : 'add';
    case REVIEW_PATH:
      return 'review';
    case PROFILE_PATH:
      return 'targets';
    default:
      return null;
  }
}

/** The hifz write an outbox row holds; null for a row that is not one. */
export function hifzOpOf(op: Pick<OutboxOp, 'method' | 'path' | 'body'>): HifzOp | null {
  const kind = kindOf(op);
  if (!kind) return null;
  try {
    const body: unknown = JSON.parse(op.body);
    return typeof body === 'object' && body !== null ? ({ kind, body } as HifzOp) : null;
  } catch {
    return null;
  }
}

export const sameAyah = (a: AyahSpot, b: AyahSpot) => a.surah === b.surah && a.ayah === b.ayah;

const after = (at: AyahSpot) => ayahAt((ayahIndex(at.surah, at.ayah) + 1) % TOTAL_AYAT);

/** The server passes over āyāt already in the list; the ones the phone knows of are those due. */
function nextFree(day: HifzDay): HifzDay {
  let { nextNew } = day;
  if (!nextNew) return day;
  if (day.totals.total >= TOTAL_AYAT) return { ...day, nextNew: null };
  const taken = new Set(day.due.map((e) => ayahIndex(e.surah, e.ayah)));
  while (taken.has(ayahIndex(nextNew.surah, nextNew.ayah))) nextNew = after(nextNew);
  return nextNew === day.nextNew ? day : { ...day, nextNew };
}

/** One more or one fewer āyah of a surah in the list. */
function changeSurah(surahs: HifzDay['surahs'], surah: number, by: 1 | -1): HifzDay['surahs'] {
  const old = surahs.find((s) => s.surah === surah) ?? { surah, memorised: 0, solid: 0 };
  const row = { ...old, memorised: old.memorised + by };
  return [...surahs.filter((s) => s.surah !== surah), ...(row.memorised > 0 ? [row] : [])].sort(
    (a, b) => a.surah - b.surah
  );
}

/** The numbers of `day` after one write, as far as the phone can know them. */
export function hifzAfter(d: HifzDay, day: string, op: HifzOp): HifzDay {
  switch (op.kind) {
    case 'next':
    case 'add': {
      const { surah, ayah, date } = op.body;
      const moved = op.kind === 'next' ? { ...d, nextNew: after(op.body) } : d;
      if (d.due.some((e) => sameAyah(e, op.body))) return moved;
      return {
        ...moved,
        today: date === day ? { ...d.today, newCount: d.today.newCount + 1 } : d.today,
        totals: { ...d.totals, new: d.totals.new + 1, total: d.totals.total + 1 },
        surahs: changeSurah(d.surahs, surah, 1),
        due: [...d.due, { surah, ayah, state: 'new' as const, dueDate: date }].sort(
          (a, b) =>
            a.dueDate.localeCompare(b.dueDate) ||
            ayahIndex(a.surah, a.ayah) - ayahIndex(b.surah, b.ayah)
        ),
      };
    }
    case 'review': {
      const { date } = op.body;
      return {
        ...d,
        today: date === day ? { ...d.today, revisionCount: d.today.revisionCount + 1 } : d.today,
        due: d.due.filter((e) => !sameAyah(e, op.body)),
      };
    }
    case 'remove': {
      const entry = d.due.find((e) => sameAyah(e, op.body));
      if (!entry) return d;
      return {
        ...d,
        totals: {
          ...d.totals,
          [entry.state]: Math.max(0, d.totals[entry.state] - 1),
          total: Math.max(0, d.totals.total - 1),
        },
        surahs: changeSurah(d.surahs, entry.surah, -1),
        due: d.due.filter((e) => e !== entry),
      };
    }
    case 'targets': {
      const { dailyNewTarget, dailyRevisionTarget } = op.body;
      return { ...d, targets: { dailyNewTarget, dailyRevisionTarget } };
    }
  }
}

/** The server's numbers with the person's unsent writes laid over them. */
export const hifzAsShown = (server: HifzDay, day: string, ops: readonly HifzOp[]): HifzDay =>
  nextFree(ops.reduce((d, op) => hifzAfter(d, day, op), server));

/** A copy saved on another day, for today without a connection: what was due still is; nothing is done today. */
export const carriedOver = (d: HifzDay): HifzDay => ({
  ...d,
  today: { newCount: 0, revisionCount: 0 },
});

/** What a new account starts with (web `guestRecords.ts`). */
export const GUEST_HIFZ: HifzDay = {
  targets: { dailyNewTarget: 3, dailyRevisionTarget: 15 },
  today: { newCount: 0, revisionCount: 0 },
  streak: 0,
  totals: { new: 0, learning: 0, consolidating: 0, solid: 0, total: 0 },
  surahs: [],
  due: [],
  nextNew: { surah: 1, ayah: 1 },
};
