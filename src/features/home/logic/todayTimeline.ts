// Ported from the website's utils/todayTimeline.ts (origin/main 3256bfc7), unchanged in its rules (P4-15).
// The adhkar functions are here for P5; Home shows no adhkar card until the routine it opens is ported.
//
// Home "Today" timeline (audit T3.4 / UX-03): the five prayers as the day's
// spine, with the morning and evening adhkār in their windows.
//
// Adhkār windows (Istiak, 2026-10-09, revised the same day): the card shows
// only while its window is open.
//  - Morning = Fajr until sunrise, on the Fajr card: "glorify the praise of
//    your Lord before the rising of the sun" (Quran 50:39, checked on quran.com).
//  - Evening = Maghrib until ʿIshāʾ, on the Maghrib card: "when evening came"
//    the Prophet said "amsaynā…" and asked for the good of "this night"
//    (Ṣaḥīḥ Muslim 2723a, sunnah.com 48/100, Ibn Masʿūd); the night begins at
//    Maghrib. Scholars give later ends too; Istiak chose ʿIshāʾ.

import { type PrayerTimesResult } from '@bustandeen/core';

export const TIMELINE_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type TimelinePrayer = (typeof TIMELINE_PRAYERS)[number];
export type TimelineStatus = 'completed' | 'kaza' | 'missed' | 'pending';
export type AdhkarPeriod = 'morning' | 'evening';

export const ADHKAR_REFS: Record<AdhkarPeriod, string> = {
  morning: 'Quran 50:39',
  evening: 'Ṣaḥīḥ Muslim 2723',
};

export interface TimelineRow {
  id: TimelinePrayer;
  time: Date;
  status: TimelineStatus;
  current: boolean;
  /** The adhkār card on this prayer's row, present only while its window is open. */
  adhkar?: { period: AdhkarPeriod; until: Date };
}

// Every `times` here is the PRAYER DATE's (salat/logic/salatDay.ts prayerDateTimes): before Fajr
// they are last evening's, so ʿIshāʾ after midnight is the row that is still open, and far
// north it is still Maghrib until that ʿIshāʾ begins (audit M14, M15).

/** The prayer whose time is running now: the last one started. */
export function currentPrayer(times: PrayerTimesResult, now: Date): TimelinePrayer {
  let cur: TimelinePrayer = 'isha';
  for (const id of TIMELINE_PRAYERS) if (now >= times[id]) cur = id;
  return cur;
}

/** Which adhkār window is open, if any. */
export function adhkarWindow(times: PrayerTimesResult, now: Date): AdhkarPeriod | null {
  if (now >= times.fajr && now < times.sunrise) return 'morning';
  if (now >= times.maghrib && now < times.isha) return 'evening';
  return null;
}

/** The open adhkār window with the prayer card it belongs to and its end. */
export function openAdhkar(
  times: PrayerTimesResult,
  now: Date
): { prayer: TimelinePrayer; period: AdhkarPeriod; until: Date } | null {
  const period = adhkarWindow(times, now);
  if (period === 'morning') return { prayer: 'fajr', period, until: times.sunrise };
  if (period === 'evening') return { prayer: 'maghrib', period, until: times.isha };
  return null;
}

const normalise = (s: string | undefined): TimelineStatus =>
  s === 'completed' || s === 'kaza' || s === 'missed' ? s : 'pending';

export function buildTimeline(
  times: PrayerTimesResult,
  now: Date,
  statuses: Partial<Record<TimelinePrayer, string | undefined>>
): TimelineRow[] {
  const cur = currentPrayer(times, now);
  const open = openAdhkar(times, now);
  return TIMELINE_PRAYERS.map((id) => {
    const row: TimelineRow = {
      id,
      time: times[id],
      status: normalise(statuses[id]),
      current: id === cur,
    };
    if (open?.prayer === id) row.adhkar = { period: open.period, until: open.until };
    return row;
  });
}

/**
 * Whether Home may offer "Mark Done" for the current prayer. Kept narrow on
 * purpose (Istiak: current prayer only); anything unusual goes to the Salat
 * page, which owns qaṣr, jamʿ, kaza and Miss:
 *  - not already Done/Kaza, and not in Rayhanah days or Musafir mode;
 *  - the row being written is the prayer date (salat/logic/salatDay.ts) in every day setting.
 */
export function canMarkFromHome(opts: {
  status: TimelineStatus;
  times: PrayerTimesResult;
  now: Date;
  excused: boolean;
  travelling: boolean;
}): boolean {
  const { status, excused, travelling } = opts;
  if (status === 'completed' || status === 'kaza') return false;
  return !excused && !travelling;
}

/**
 * When a prayer's own time is over (after this it can only be prayed as
 * qaḍāʾ). Fajr ends at sunrise, Ẓuhr when ʿAṣr begins (the saved madhab's
 * ʿAṣr), ʿAṣr at sunset (praying it in the disliked last minutes is still on
 * time, so the app's 17-minute makrūh margin does not count here), Maghrib
 * when ʿIshāʾ begins. ʿIshāʾ is not listed: it is the last prayer of the
 * Fajr-to-Fajr day and is settled by the day boundary instead.
 */
const KAZA_AFTER: Record<Exclude<TimelinePrayer, 'isha'>, keyof PrayerTimesResult> = {
  fajr: 'sunrise',
  dhuhr: 'asr',
  asr: 'sunset',
  maghrib: 'isha',
};

/** Whether the prayer's own time is over. Never for ʿIshāʾ, which the day boundary settles. */
export const timeOver = (prayer: TimelinePrayer, times: PrayerTimesResult, now: Date): boolean =>
  prayer !== 'isha' && now >= times[KAZA_AFTER[prayer]];

/**
 * Whether Home offers the one-tap "Kaza" for a prayer: its time is over on
 * the tracking day being shown and it is still pending or Miss. Never for
 * ʿIshāʾ (an unmarked ʿIshāʾ becomes Miss at the day boundary and goes into
 * kaza debt, as before). Same rules as canMarkFromHome: not in Rayhanah days or
 * Musafir mode (qaṣr and jamʿ stay on the Salat page).
 *
 * `times` are the prayer date's.
 */
export function canKazaFromHome(opts: {
  prayer: TimelinePrayer;
  status: TimelineStatus;
  times: PrayerTimesResult;
  now: Date;
  excused: boolean;
  travelling: boolean;
}): boolean {
  const { prayer, status, times, now } = opts;
  if (status !== 'pending' && status !== 'missed') return false;
  if (!canMarkFromHome(opts)) return false;
  return timeOver(prayer, times, now);
}
