import { TAHLIL_NAME } from '@/features/zikr/content';
import { PREF_KEYS, type PrefStore } from '@/lib/prefs';

import type { PrayerId } from '../types';

// The after-salat tasbih and Ayatul Kursi ticks (the website's `utils/salatPrefs.ts` and
// `components/salat/useSalatDhikrCredit.tsx`, v5.203.1). Ticking one on a prayer adds its counts to the zikr
// counter; un-ticking it, or clearing the prayer, takes back exactly what was added.

/** The two authentic ways to reach a hundred after a fard prayer. Both are sahih; the person picks theirs. */
export type TasbihMode = 'tahlil' | 'takbir34';

export interface TasbihModeMeta {
  id: TasbihMode;
  /** Zikr names as the counter keys them (CORE_ZIKR names). */
  steps: readonly { zikr: string; count: number }[];
  /** Verified on sunnah.com (web register); shown as written, through `translateReference` for Bangla. */
  source: string;
  grade: string;
}

export const TASBIH_MODES: readonly TasbihModeMeta[] = [
  {
    id: 'tahlil',
    steps: [
      { zikr: 'SubhanAllah', count: 33 },
      { zikr: 'Alhamdulillah', count: 33 },
      { zikr: 'Allahu Akbar', count: 33 },
      { zikr: TAHLIL_NAME, count: 1 },
    ],
    source: 'Ṣaḥīḥ Muslim 597a',
    grade: 'Ṣaḥīḥ',
  },
  {
    id: 'takbir34',
    steps: [
      { zikr: 'SubhanAllah', count: 33 },
      { zikr: 'Alhamdulillah', count: 33 },
      { zikr: 'Allahu Akbar', count: 34 },
    ],
    source: 'Ṣaḥīḥ Muslim 596a',
    grade: 'Ṣaḥīḥ',
  },
];

export const DEFAULT_TASBIH_MODE: TasbihMode = 'takbir34';
export const AYATUL_KURSI_ZIKR = 'Ayatul Kursi';
export type DhikrTick = 'tasbeeh' | 'ayatulKursi';

export function tasbihModeMeta(mode: TasbihMode): TasbihModeMeta {
  return TASBIH_MODES.find((m) => m.id === mode) ?? TASBIH_MODES[0]!;
}

/** What one tasbih tick is worth, as `{ zikr: amount }`; sign -1 takes it back. */
export function tasbihDeltas(mode: TasbihMode, sign: 1 | -1 = 1): Record<string, number> {
  const out: Record<string, number> = {};
  for (const step of tasbihModeMeta(mode).steps) {
    out[step.zikr] = (out[step.zikr] ?? 0) + step.count * sign;
  }
  return out;
}

/** The stored mode; anything else (the counter's own '1'/'0' toggle once shared the key) is the default. */
export function getTasbihMode(prefs: PrefStore): TasbihMode {
  const v = prefs.getString(PREF_KEYS.tasbihBreakdown);
  return v === 'takbir34' || v === 'tahlil' ? v : DEFAULT_TASBIH_MODE;
}

export function setTasbihMode(prefs: PrefStore, mode: TasbihMode): void {
  prefs.setString(PREF_KEYS.tasbihBreakdown, mode);
}

/** Auto-count dhikr: on unless set off (it was always on before the setting existed). */
export function getAutoCountDhikr(prefs: PrefStore): boolean {
  const v = prefs.getString(PREF_KEYS.salatAutoCount);
  return v === undefined ? true : v === '1';
}

export function setAutoCountDhikr(prefs: PrefStore, on: boolean): void {
  prefs.setString(PREF_KEYS.salatAutoCount, on ? '1' : '0');
}

// Which of today's ticks really added counts. Needed because auto-count can change between ticking and
// un-ticking. One record for one prayer date; a new date simply overwrites it.
type Credited = Record<string, boolean | string>;

function readCredited(prefs: PrefStore, today: string): Credited {
  try {
    const raw = prefs.getString(PREF_KEYS.salatDhikrCredited);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { date?: unknown; credited?: unknown };
    return parsed.date === today && parsed.credited && typeof parsed.credited === 'object'
      ? (parsed.credited as Credited)
      : {};
  } catch {
    return {};
  }
}

/**
 * Whether a credit was given that can still be taken back. A prayer keeps its prayer date until Fajr, but the
 * counter day can change in between, and counts added to a day that closed are not taken from the new one.
 */
export function wasDhikrCredited(
  prefs: PrefStore,
  today: string,
  prayer: PrayerId,
  type: DhikrTick,
  counterDay?: string
): boolean {
  const on = readCredited(prefs, today)[`${prayer}:${type}`];
  if (typeof on === 'string') return counterDay === undefined || on === counterDay;
  return on ?? false;
}

export function setDhikrCredited(
  prefs: PrefStore,
  today: string,
  prayer: PrayerId,
  type: DhikrTick,
  value: boolean,
  counterDay?: string
): void {
  const record = readCredited(prefs, today);
  const key = `${prayer}:${type}`;
  if (value) record[key] = counterDay ?? true;
  else delete record[key];
  prefs.setString(PREF_KEYS.salatDhikrCredited, JSON.stringify({ date: today, credited: record }));
}

export type DhikrCreditPlan =
  /** Not a change, or a take-back with nothing to take back. */
  | { kind: 'none' }
  /** A tick on another day: saved, no counts (they would land on the wrong counter day). */
  | { kind: 'todayOnly' }
  /** Auto-count off: the tick is saved, no counts. */
  | { kind: 'markedOnly' }
  | { kind: 'credit'; deltas: Record<string, number>; on: boolean };

/** What a tick change does to the counter (web `creditDhikr`). `was`: the tick before this change. */
export function planDhikrCredit(args: {
  type: DhikrTick;
  on: boolean;
  was: boolean;
  /** The day on screen and the prayer date now. */
  date: string;
  today: string;
  autoCount: boolean;
  /** Whether this tick's credit can be taken back (wasDhikrCredited with the counter day now). */
  credited: boolean;
  mode: TasbihMode;
}): DhikrCreditPlan {
  const { type, on, was, date, today, autoCount, credited, mode } = args;
  if (was === on) return { kind: 'none' };
  if (date !== today) return on ? { kind: 'todayOnly' } : { kind: 'none' };
  if (on && !autoCount) return { kind: 'markedOnly' };
  if (!on && !credited) return { kind: 'none' };
  const sign = on ? 1 : -1;
  return {
    kind: 'credit',
    deltas: type === 'tasbeeh' ? tasbihDeltas(mode, sign) : { [AYATUL_KURSI_ZIKR]: sign },
    on,
  };
}
