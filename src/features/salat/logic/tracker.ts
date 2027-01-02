import {
  calcPrayerTimesForDay,
  getCurrentAndNextPrayer,
  getNight,
  getPrayerEndTime,
  type PrayerTimesResult,
  type SavedPlace,
} from '@bustandeen/core';

import {
  PRAYER_IDS,
  type MissedReason,
  type PrayerEntry,
  type PrayerId,
  type PrayerLocation,
  type SalatLog,
} from '../types';
import type { PrayerTiming } from './display';
import { normaliseStatus } from './status';
import type { UpdatePrayerVars } from './writes';

// The Salat tab's tap rules and clock (the website's `useSalatPrayerHandlers` and `useSalatTrackerState`,
// v5.203.1). Pure: the screen passes the time, the place and the log. Musafir (qasr, jam') and the dhikr credit
// of the after-salat Tasbeeh / Ayatul Kursi are not part of this task (P4-09 and the Musafir wave).

/** The prayer clock of one prayer date at the saved place. */
export interface DayClock {
  /** Each prayer's start. */
  starts: Record<PrayerId, Date>;
  /** Each prayer's end (core `getPrayerEndTime`; Isha: its earlier end, the middle of the night). */
  ends: Record<PrayerId, Date>;
  /** Asr can still be prayed on time until here; its `ends` is before the disliked last minutes (as on Home). */
  sunset: Date;
  /** Isha's final end: the next Fajr (core `getNight`). */
  ishaFinal: Date;
  /** The prayer whose time it is now (Asr until sunset), unless in a gap where none is (sunrise to Dhuhr). */
  current: PrayerId | null;
}

/** Null without a place or when the sun does not give the times (the website shows no times then). */
export function dayClock(date: string, now: Date, place: SavedPlace | null): DayClock | null {
  if (!place) return null;
  try {
    const full: PrayerTimesResult = calcPrayerTimesForDay(place.latitude, place.longitude, date);
    const info = getCurrentAndNextPrayer(full, now, place);
    const starts = {} as Record<PrayerId, Date>;
    const ends = {} as Record<PrayerId, Date>;
    for (const id of PRAYER_IDS) {
      starts[id] = full[id];
      ends[id] = getPrayerEndTime(id, full, place);
    }
    const current = info.currentEnded
      ? null
      : (PRAYER_IDS as readonly string[]).includes(info.current)
        ? (info.current as PrayerId)
        : null;
    return { starts, ends, sunset: full.sunset, ishaFinal: getNight(full, place).end, current };
  } catch {
    return null;
  }
}

/** The later end of a prayer that has two, Asr at sunset and Isha at Fajr; undefined when its `ends` is its only one (Isha
 *  far north in summer). */
export function finalEndOf(id: PrayerId, clock: DayClock): Date | undefined {
  const end = id === 'asr' ? clock.sunset : id === 'isha' ? clock.ishaFinal : undefined;
  return end && end > clock.ends[id] ? end : undefined;
}

/** Where a prayer of the open prayer date stands now (web `isFuturePrayer`, `isCurrentPrayer`, `isOverdueToday`). */
export function prayerTiming(
  id: PrayerId,
  clock: DayClock | null,
  now: Date
): PrayerTiming | undefined {
  if (!clock) return undefined;
  if (clock.starts[id] > now) return 'future';
  if (clock.current === id) return 'current';
  if (now > (id === 'asr' ? clock.sunset : clock.ends[id])) return 'overdue';
  return 'earlier';
}

export interface TapContext {
  signedIn: boolean;
  /** The selected prayer date. */
  date: string;
  /** The selected date is today's prayer date. */
  isToday: boolean;
  log: SalatLog | undefined;
  clock: DayClock | null;
  now: Date;
}

export type TapPlan =
  /** A guest: show the sign-in sheet; nothing is saved. */
  | { kind: 'guest' }
  /** Today and its time has not come: "This prayer's time hasn't arrived yet." */
  | { kind: 'tooEarly' }
  | {
      kind: 'write';
      vars: UpdatePrayerVars;
      /** The row to open after the tap (details for Done / Kaza / Miss), or null to close. */
      expand: PrayerId | null;
      /** Every prayer of the day is Done or Kaza after this tap. */
      allDone: boolean;
    };

const isDone = (s: string | undefined) => {
  const n = normaliseStatus(s);
  return n === 'completed' || n === 'kaza';
};

/** A tap on Done, Kaza or Miss (web `handleStatus`). */
export function planStatus(
  ctx: TapContext,
  prayer: PrayerId,
  tapped: 'completed' | 'kaza' | 'missed'
): TapPlan {
  if (!ctx.signedIn) return { kind: 'guest' };
  const current: PrayerEntry | undefined = ctx.log?.prayers[prayer];
  if (ctx.isToday && ctx.clock && ctx.clock.starts[prayer] > ctx.now && !current?.jam) {
    return { kind: 'tooEarly' };
  }
  // The same status again clears it, except over a Miss the app counted: then Miss makes it the person's own.
  const status = normaliseStatus(current?.status) === tapped && !current?.auto ? 'pending' : tapped;

  if (status === 'completed' || status === 'kaza') {
    const allDone = PRAYER_IDS.every((p) =>
      p === prayer ? true : isDone(ctx.log?.prayers[p]?.status)
    );
    return {
      kind: 'write',
      vars: {
        prayer,
        status,
        date: ctx.date,
        location: current?.location ?? 'home',
        tasbeeh: current?.tasbeeh ?? false,
        ayatulKursi: current?.ayatulKursi ?? false,
        windowStart: ctx.clock?.starts[prayer].toISOString(),
        windowEnd: ctx.clock?.ends[prayer].toISOString(),
      },
      expand: prayer,
      allDone,
    };
  }
  if (status === 'missed') {
    return {
      kind: 'write',
      vars: { prayer, status, date: ctx.date, missedReason: current?.missedReason },
      expand: prayer,
      allDone: false,
    };
  }
  return { kind: 'write', vars: { prayer, status, date: ctx.date }, expand: null, allDone: false };
}

/** Why it was missed; the same reason again clears it (web `handleMissedReason`). */
export function planMissedReason(
  ctx: Pick<TapContext, 'signedIn' | 'date' | 'log'>,
  prayer: PrayerId,
  reason: MissedReason
): { kind: 'guest' } | { kind: 'write'; vars: UpdatePrayerVars } {
  if (!ctx.signedIn) return { kind: 'guest' };
  const current = ctx.log?.prayers[prayer];
  return {
    kind: 'write',
    vars: {
      prayer,
      status: 'missed',
      date: ctx.date,
      missedReason: current?.missedReason === reason ? undefined : reason,
    },
  };
}

/** Where it was prayed (web `handleSubTag`, location part). On an unmarked prayer it marks it Done. */
export function planLocation(
  ctx: Pick<TapContext, 'signedIn' | 'date' | 'log'>,
  prayer: PrayerId,
  location: PrayerLocation
): { kind: 'guest' } | { kind: 'write'; vars: UpdatePrayerVars } {
  if (!ctx.signedIn) return { kind: 'guest' };
  const current = ctx.log?.prayers[prayer];
  const status = normaliseStatus(current?.status);
  return {
    kind: 'write',
    vars: {
      prayer,
      status: status === 'pending' ? 'completed' : status,
      date: ctx.date,
      location,
      tasbeeh: current?.tasbeeh ?? false,
      ayatulKursi: current?.ayatulKursi ?? false,
      windowStart: current?.windowStart,
      windowEnd: current?.windowEnd,
    },
  };
}

/** An after-salat tick (web `handleSubTag`, tasbih and Ayatul Kursi part). On an unmarked prayer it marks it Done. */
export function planTick(
  ctx: Pick<TapContext, 'signedIn' | 'date' | 'log'>,
  prayer: PrayerId,
  type: 'tasbeeh' | 'ayatulKursi',
  on: boolean
): { kind: 'guest' } | { kind: 'write'; vars: UpdatePrayerVars } {
  if (!ctx.signedIn) return { kind: 'guest' };
  const current = ctx.log?.prayers[prayer];
  const status = normaliseStatus(current?.status);
  return {
    kind: 'write',
    vars: {
      prayer,
      status: status === 'pending' ? 'completed' : status,
      date: ctx.date,
      location: current?.location ?? 'home',
      tasbeeh: type === 'tasbeeh' ? on : (current?.tasbeeh ?? false),
      ayatulKursi: type === 'ayatulKursi' ? on : (current?.ayatulKursi ?? false),
      windowStart: current?.windowStart,
      windowEnd: current?.windowEnd,
    },
  };
}

/** Ticks whose credit a status change takes back: moving a Done or Kaza prayer to anything else (web). */
export function ticksLost(
  current: PrayerEntry | undefined,
  next: UpdatePrayerVars['status']
): ('tasbeeh' | 'ayatulKursi')[] {
  if (!isDone(current?.status) || isDone(next)) return [];
  const out: ('tasbeeh' | 'ayatulKursi')[] = [];
  if (current?.tasbeeh) out.push('tasbeeh');
  if (current?.ayatulKursi) out.push('ayatulKursi');
  return out;
}

/** The day one before or after (web `offsetDate`, at noon so a clock change cannot skip a day). */
export function offsetDate(base: string, delta: number): string {
  const d = new Date(`${base}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Friday by the calendar (web `isCivilFriday`). Jumu'ah is not for a sister (Sunan Abu Dawud 1067, web rule),
 *  and a Dhuhr logged shortened (qasr, from Musafir on the website) is an ordinary Dhuhr, as the server keeps it
 *  (web `!isQasrRow`). */
export function isJumuah(
  date: string,
  prayer: PrayerId,
  female: boolean,
  entry?: Partial<PrayerEntry>
): boolean {
  return (
    isBrothersFriday(date, prayer, female) && entry?.qasr !== true && !autoMarkedAsDhuhr(entry)
  );
}

/** A Friday Dhuhr where Jumu'ah is due unless he travels: the server saves any mark of his own as at the mosque. */
export function isBrothersFriday(date: string, prayer: PrayerId, female: boolean): boolean {
  return prayer === 'dhuhr' && !female && new Date(`${date}T12:00:00`).getDay() === 5;
}

/** "Auto-mark prayers" saves Jumu'ah as at the mosque, so another place, or none, is a traveller's Dhuhr. One whose
 *  chosen place is the mosque cannot be told apart from Jumu'ah here. */
const autoMarkedAsDhuhr = (e?: Partial<PrayerEntry>): boolean =>
  e?.auto === true && normaliseStatus(e.status) === 'completed' && e.location !== 'mosque';
