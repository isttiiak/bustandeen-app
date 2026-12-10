import { useSyncExternalStore } from 'react';

import type { PrayerTiming } from './logic/display';
import type { PrayerEntry, PrayerId, SalatDebt } from './types';

// Prototype only (task P4-05): sample days so the owner can review every state of the Salat tab on a phone. No
// server call, nothing saved or synced. Replaced by the real reads and writes in P4-06.

export const SAMPLE_DAYS = ['today', 'past', 'friday', 'rayhanah'] as const;
export type SampleDay = (typeof SAMPLE_DAYS)[number];

export interface SamplePrayer {
  entry: PrayerEntry;
  /** Today only: where the prayer stands at the pretend time. */
  timing?: PrayerTiming;
  /** "HH:MM" start and end at the sample place (Dhaka), shown on today's rows. */
  start: string;
  end: string;
}

export interface SampleDayData {
  /** The prayer date. */
  date: string;
  isToday: boolean;
  /** Friday's Dhuhr is Jumu'ah (the sample person is a brother). */
  jumuah: boolean;
  /** Prayers excused by Rayhanah days that ended on this date (display only, rule 7). */
  excused: PrayerId[];
  prayers: Record<PrayerId, SamplePrayer>;
}

// Dhaka-like times, mid December.
const TIMES: Record<PrayerId, [string, string]> = {
  fajr: ['05:10', '06:28'],
  dhuhr: ['11:54', '15:36'],
  asr: ['15:36', '17:14'],
  maghrib: ['17:14', '18:33'],
  isha: ['18:33', '23:52'],
};

const day = (
  date: string,
  isToday: boolean,
  entries: Record<PrayerId, PrayerEntry>,
  extra: Partial<Pick<SampleDayData, 'jumuah' | 'excused'>> & {
    timing?: Partial<Record<PrayerId, PrayerTiming>>;
  } = {}
): SampleDayData => ({
  date,
  isToday,
  jumuah: extra.jumuah ?? false,
  excused: extra.excused ?? [],
  prayers: Object.fromEntries(
    (Object.keys(TIMES) as PrayerId[]).map((id) => [
      id,
      { entry: entries[id], timing: extra.timing?.[id], start: TIMES[id][0], end: TIMES[id][1] },
    ])
  ) as Record<PrayerId, SamplePrayer>,
});

/** The sample days. "Today" is 10 December 2026 at about 4 PM: Asr is the current prayer. */
export const SAMPLES: Record<SampleDay, SampleDayData> = {
  today: day(
    '2026-12-10',
    true,
    {
      fajr: { status: 'completed', location: 'mosque' },
      dhuhr: { status: 'pending' },
      asr: { status: 'pending' },
      maghrib: { status: 'pending' },
      isha: { status: 'pending' },
    },
    {
      timing: {
        fajr: 'earlier',
        dhuhr: 'overdue',
        asr: 'current',
        maghrib: 'future',
        isha: 'future',
      },
    }
  ),
  past: day('2026-12-09', false, {
    fajr: { status: 'kaza' },
    dhuhr: { status: 'completed', location: 'jamat' },
    asr: { status: 'missed', missedReason: 'busy' },
    // The server's sweep: becomes "pending" in the sample when counting is off (it would not have run).
    maghrib: { status: 'missed', auto: true },
    isha: { status: 'completed', location: 'home' },
  }),
  friday: day(
    '2026-12-04',
    false,
    {
      fajr: { status: 'completed', location: 'home' },
      dhuhr: { status: 'completed', location: 'mosque' },
      asr: { status: 'completed', location: 'mosque' },
      maghrib: { status: 'completed', location: 'jamat' },
      isha: { status: 'kaza' },
    },
    { jumuah: true }
  ),
  rayhanah: day(
    '2026-12-07',
    false,
    {
      fajr: { status: 'pending' },
      dhuhr: { status: 'pending' },
      asr: { status: 'completed', location: 'home' },
      maghrib: { status: 'completed', location: 'home' },
      isha: { status: 'completed', location: 'home' },
    },
    { excused: ['fajr', 'dhuhr'] }
  ),
};

export const SAMPLE_DEBT: SalatDebt = {
  owed: { fajr: 3, dhuhr: 1, asr: 2, maghrib: 1, isha: 0 },
  totalOwed: 7,
  since: '2026-11-01',
  counting: true,
};

export interface SalatProto {
  day: SampleDay;
  /** "Count kaza debt". */
  counting: boolean;
  /** Pretend the phone is offline: marks wait in the outbox. */
  offline: boolean;
  /** Pretend no one is signed in. */
  guest: boolean;
  /** Open the details of this prayer (for screenshots). */
  open: PrayerId | null;
  /** Open the kaza debt card (for screenshots). */
  debtOpen: boolean;
}

let state: SalatProto = {
  day: 'today',
  counting: true,
  offline: false,
  guest: false,
  open: null,
  debtOpen: false,
};
const listeners = new Set<() => void>();

export function setSalatProto(patch: Partial<SalatProto>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useSalatProto(): SalatProto {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}

/** The sample day as the server would send it: with counting off its sweep has not run, so no automatic Miss. */
export function sampleEntries(d: SampleDayData, counting: boolean): Record<PrayerId, PrayerEntry> {
  return Object.fromEntries(
    Object.entries(d.prayers).map(([id, p]) => [
      id,
      !counting && p.entry.auto ? { status: 'pending' } : p.entry,
    ])
  ) as Record<PrayerId, PrayerEntry>;
}
