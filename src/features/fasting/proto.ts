import {
  ramadanWindow,
  resolveHijriDay,
  type HijriYmd,
  type RamadanWindow,
} from '@bustandeen/core';
import { useSyncExternalStore } from 'react';

import { MIN_RAKAT, type RakatOverrides } from '@/features/salat/logic/nafl';
import type { NaflEntry } from '@/features/salat/types';
import { addDays, noonOf } from '@/lib/days';

import type { FastingCategory, FastingStatus, VoluntaryKind } from './types';

// Prototype only (task P7-05): sample days so the owner can review every state of the Ramadan and Fasting pages on a
// phone. No server call, nothing saved or synced. Replaced by the P7-04 reads and writes in P7-06 and P7-07.
// Dates, Hijri dates (Umm al-Qura) and the day's rules are core's; only the logs and clock times are made up.

/** The Hijri date moved by the person's days. The sample has no stored choice, so the shift is applied to the day
 *  itself; the same date as core's own offset of -2 to +2 (core 0.13.0). */
export const sampleHijri = (day: string, shift = 0): HijriYmd =>
  resolveHijriDay({
    manual: false,
    userOffset: 0,
    country: null,
    records: [],
    day: shift ? addDays(day, shift) : day,
  }).hijri;

const windows = new Map<string, RamadanWindow>();
export function sampleWindow(day: string, shift: number): RamadanWindow {
  const key = `${day}:${shift}`;
  let w = windows.get(key);
  if (!w) {
    w = ramadanWindow(day, (d) => sampleHijri(d, shift));
    windows.set(key, w);
  }
  return w;
}

export interface SampleLog {
  status: FastingStatus;
  category: FastingCategory;
  kind?: VoluntaryKind;
}
export type SampleLogs = Readonly<Record<string, SampleLog>>;

// ---------------------------------------------------------------------------------------------------- Ramadan page

export const RAMADAN_SCENES = [
  'countdown',
  'firstNight',
  'beforeDawn',
  'fasting',
  'logged',
  'evening',
  'lastTen',
  'lastEvening',
  'excused',
] as const;
export type RamadanScene = (typeof RAMADAN_SCENES)[number];

export interface RamadanSample {
  /** Today's fast (1 to 30), 0 on the eve, or null before Ramadan. */
  day: number | null;
  /** The pretend clock, minutes after midnight. */
  now: number;
  /** Her Rayhanah days of this Ramadan, by fast number. */
  excused: readonly number[];
}

export const RAMADAN_SAMPLES: Record<RamadanScene, RamadanSample> = {
  countdown: { day: null, now: 13 * 60 + 10, excused: [] },
  firstNight: { day: 0, now: 19 * 60 + 20, excused: [] },
  beforeDawn: { day: 13, now: 4 * 60 + 30, excused: [] },
  fasting: { day: 13, now: 13 * 60 + 10, excused: [] },
  logged: { day: 13, now: 13 * 60 + 10, excused: [] },
  evening: { day: 13, now: 19 * 60 + 20, excused: [] },
  lastTen: { day: 22, now: 19 * 60 + 20, excused: [8, 9, 10, 11, 12] },
  lastEvening: { day: 29, now: 19 * 60 + 20, excused: [] },
  excused: { day: 13, now: 13 * 60 + 10, excused: [11, 12, 13] },
};

export const COUNTDOWN_TODAY = '2027-01-19';
/** Days until Ramadan when it is within 30 days, else null (web: the make-up notice's window). */
export function ramadanSoon(today: string, shift: number): number | null {
  const n = sampleWindow(today, shift).daysUntil;
  return n > 0 && n <= 30 ? n : null;
}

/** The civil day of a sample's fast (0 is the eve). */
export const ramadanDate = (fast: number): string => addDays('2027-02-07', fast);

/** Suhoor and iftar at the sample place (Dhaka-like, February). */
export const SAMPLE_TIMES = { suhoor: 5 * 60 + 12, iftar: 17 * 60 + 57 } as const;

/** The nights whose tarawih is marked, and the fasts logged before today, by fast number. */
export function ramadanLogs(scene: RamadanScene): {
  fasts: Map<number, FastingStatus>;
  tarawih: Set<number>;
} {
  const s = RAMADAN_SAMPLES[scene];
  const fasts = new Map<number, FastingStatus>();
  const tarawih = new Set<number>();
  for (let n = 1; n <= (s.day ?? 0); n += 1) {
    if (s.excused.includes(n)) continue;
    // One day nobody logged and one broken fast, so the grid shows both.
    if (n < (s.day ?? 0) && n !== 5) fasts.set(n, n === 7 ? 'broken' : 'completed');
    if (n % 4 !== 0 && n !== s.day) tarawih.add(n);
  }
  if (['logged', 'evening', 'lastTen', 'lastEvening'].includes(scene)) {
    fasts.set(s.day ?? 0, 'completed');
  }
  return { fasts, tarawih };
}

// ---------------------------------------------------------------------------------------------------- Fasting page

export const FASTING_SCENES = [
  'normal',
  'monday',
  'arafah',
  'friday',
  'doubt',
  'eid',
  'tashriq',
  'ramadan',
  'completed',
  'intended',
  'broken',
  'tomorrow',
  'qadaNotice',
  'excused',
] as const;
export type FastingScene = (typeof FASTING_SCENES)[number];

interface FastingSample {
  today: string;
  /** Opens on tomorrow (the intention for it). */
  tomorrow?: boolean;
  /** Today's log. */
  log?: SampleLog;
  /** First day of her running Rayhanah days. */
  excusedFrom?: string;
}

const MONDAY = '2026-12-21';
const voluntary = (status: FastingStatus): SampleLog => ({
  status,
  category: 'voluntary',
  kind: 'mon_thu',
});

export const FASTING_SAMPLES: Record<FastingScene, FastingSample> = {
  normal: { today: '2026-12-15' },
  monday: { today: MONDAY },
  arafah: { today: '2026-05-26' },
  friday: { today: '2026-12-18' },
  doubt: { today: '2027-02-07' },
  eid: { today: '2027-03-09' },
  tashriq: { today: '2026-05-28' },
  ramadan: { today: '2027-02-20' },
  completed: { today: MONDAY, log: voluntary('completed') },
  intended: { today: MONDAY, log: voluntary('intended') },
  broken: { today: MONDAY, log: voluntary('broken') },
  tomorrow: { today: '2026-12-20', tomorrow: true },
  qadaNotice: { today: COUNTDOWN_TODAY },
  excused: { today: '2026-12-16', excusedFrom: '2026-12-14' },
};

/** The last six weeks: Mondays fasted (one broken), two make-up days, and Ramadan's own fasts. */
function pastLogs(sample: FastingSample): SampleLogs {
  const logs: Record<string, SampleLog> = {};
  let mondays = 0;
  for (let i = 1; i <= 42; i += 1) {
    const date = addDays(sample.today, -i);
    if (sample.excusedFrom && date >= sample.excusedFrom) continue;
    const weekday = noonOf(date).getDay();
    if (sampleHijri(date).month === 9) logs[date] = { status: 'completed', category: 'ramadan' };
    else if (weekday === 1) {
      mondays += 1;
      logs[date] = voluntary(mondays === 2 ? 'broken' : 'completed');
    } else if (weekday === 3 && i > 7 && i < 22) {
      logs[date] = { status: 'completed', category: 'qada' };
    }
  }
  if (sample.log) logs[sample.today] = sample.log;
  return logs;
}

/** Make-ups already set up on the website: the app shows them, setting them up is out of the beta (D40). */
export const SAMPLE_DEBTS = {
  qada: { done: 2 },
  kaffarah: { done: 12, target: 60 },
  vow: { done: 1, target: 3, title: { en: '3 days for shifa', bn: 'শিফার জন্য ৩ দিন' } },
} as const;

// ----------------------------------------------------------------------------------------------------------- store

export interface FastProto {
  ramadan: RamadanScene;
  fasts: Map<number, FastingStatus>;
  tarawih: Set<number>;
  fasting: FastingScene;
  selected: string;
  logs: SampleLogs;
  /** Show the make-up capsules (with none, the page has no debts). */
  debts: boolean;
  guest: boolean;
  noPlace: boolean;
  /** The website's discreet mode. Off by default, as there. */
  discreet: boolean;
  /** Show the sample card on Home. Off: sample cards stay hidden there (owner, 2026-12-11). */
  homeCard: boolean;
  /** The person's Hijri adjustment in days, or null for Automatic. */
  hijri: number | null;
  /** Ramadan's nafl, tahajjud nights and giving, by the Ramadan day they count for (Maghrib to Maghrib). */
  nafl: ReadonlyMap<number, SampleNafl>;
  tahajjud: ReadonlySet<number>;
  giving: ReadonlyMap<number, readonly Giving[]>;
  /** Minutes before suhoor ends; 0 is off. */
  suhoorReminder: number;
  iftarReminder: boolean;
  qadaOwed: number;
  /** When zikr, Quran, adhkar and hifz start a day (`bustandeen_day_start_mode` on the website). */
  dayMode: DayMode;
  /** The mode before Ramadan, while the Hijri day is on for Ramadan only. */
  dayBefore: DayMode | null;
  /** The offer has been answered. */
  dayAnswered: boolean;
}

export type DayMode = 'fajr' | 'midnight' | 'maghrib';

export const GIVING = ['gaveCharity', 'helpedSomeone', 'sharedIftar'] as const;
export type Giving = (typeof GIVING)[number];

export interface SampleNafl {
  entry: NaflEntry;
  overrides: RakatOverrides;
}
export const NO_NAFL: SampleNafl = {
  entry: { completed: false, types: [], rakat: MIN_RAKAT },
  overrides: {},
};

/** Some earlier days with giving marked; today starts open. */
function pastGiving(scene: RamadanScene): Map<number, readonly Giving[]> {
  const m = new Map<number, readonly Giving[]>();
  for (let n = 1; n < (RAMADAN_SAMPLES[scene].day ?? 0); n += 3) {
    m.set(n, [n % 2 ? 'gaveCharity' : 'helpedSomeone']);
  }
  return m;
}

export const fastingScene = (scene: FastingScene): Partial<FastProto> => {
  const s = FASTING_SAMPLES[scene];
  return {
    fasting: scene,
    selected: s.tomorrow ? addDays(s.today, 1) : s.today,
    logs: pastLogs(s),
  };
};
export const ramadanScene = (scene: RamadanScene): Partial<FastProto> => ({
  ramadan: scene,
  ...ramadanLogs(scene),
  nafl: new Map(),
  tahajjud: new Set(),
  giving: pastGiving(scene),
  // The first night asks; the last evening shows someone who said yes; the days between have answered no.
  dayMode: scene === 'lastEvening' ? 'maghrib' : 'fajr',
  dayBefore: scene === 'lastEvening' ? 'fajr' : null,
  dayAnswered: scene !== 'firstNight',
});

let state: FastProto = {
  ramadan: 'fasting',
  ...ramadanLogs('fasting'),
  fasting: 'monday',
  selected: MONDAY,
  logs: pastLogs(FASTING_SAMPLES.monday),
  debts: true,
  guest: false,
  noPlace: false,
  discreet: false,
  homeCard: false,
  hijri: null,
  nafl: new Map(),
  tahajjud: new Set(),
  giving: pastGiving('fasting'),
  suhoorReminder: 30,
  iftarReminder: true,
  qadaOwed: 6,
  dayMode: 'fajr',
  dayBefore: null,
  dayAnswered: true,
};
const listeners = new Set<() => void>();

export function setFastProto(patch: Partial<FastProto>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** For tests. */
export const getFastProto = (): FastProto => state;

export function useFastProto(): FastProto {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}
