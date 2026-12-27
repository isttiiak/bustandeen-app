// The salat tracker's server shapes, as the website reads them (`hooks/useSalatLog.ts`, `useSalatDebt.ts`,
// web v5.203.1). Field names are the server's.

export const PRAYER_IDS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerId = (typeof PRAYER_IDS)[number];

export type PrayerStatus = 'completed' | 'kaza' | 'missed' | 'pending';
export type PrayerLocation = 'home' | 'mosque' | 'jamat';

export const MISSED_REASONS = ['sleep', 'travel', 'forgot', 'busy', 'other'] as const;
export type MissedReason = (typeof MISSED_REASONS)[number];

export type JamKind = 'taqdim' | 'takhir';

export interface PrayerEntry {
  status: PrayerStatus;
  /** The moment of the tap, kept by the server. */
  prayedAt?: string;
  location?: PrayerLocation;
  tasbeeh?: boolean;
  ayatulKursi?: boolean;
  windowStart?: string;
  windowEnd?: string;
  missedReason?: MissedReason;
  /** Musafir (not in the app before its wave): kept as the server sends it, never changed here. */
  qasr?: boolean;
  jam?: JamKind;
  /** Marked by the server, not by the person: a Miss by its sweep (WEB-04), a Done by "Auto-mark prayers" (web
   *  v5.207.0). Any mark of theirs clears it. */
  auto?: boolean;
}

/** The web's nafl type ids (`NAFL_TYPE_IDS`, backend `updateNaflSchema`). */
export const NAFL_TYPE_IDS = [
  'tahajjud',
  'ishraq',
  'duha',
  'awwabin',
  'witr',
  'tahiyyat_wudu',
  'tahiyyat_masjid',
  'hajat',
  'istikharah',
  'tarawih',
] as const;
export type NaflType = (typeof NAFL_TYPE_IDS)[number];

export interface NaflEntry {
  completed: boolean;
  types: NaflType[];
  rakat: number;
  completedAt?: string;
}

export interface SalatLog {
  _id: string;
  userId: string;
  /** The prayer date (CLAUDE.md rule 5). */
  date: string;
  prayers: Record<PrayerId, PrayerEntry>;
  nafl: NaflEntry;
}

export interface SalatDebt {
  owed: Record<PrayerId, number>;
  totalOwed: number;
  /** The day the current counting period started; null with no debt record yet. */
  since: string | null;
  /** Dates to confirm after the switch to prayer dates (absent in some replies). */
  confirmDates?: string[];
  /** Those of them that waited for a check-in when auto-mark was turned off (web v5.207.0). */
  autoHeld?: string[];
  /** A new person's first day: the prayers that had begun before they started are not counted. */
  firstDay?: { date: string; notCounted: PrayerId[] } | null;
  /** "Count kaza debt" (WEB-04). Absent from an older server: on. */
  counting?: boolean;
}

/** "Auto-mark prayers" as far as the app shows it (web `AutoMark`). Turning it on and answering its check-in stay on
 *  the website. */
export interface AutoMark {
  on: boolean;
  /** The date of the next check-in; prayers from it on wait for the answer. */
  due: string | null;
  checkInDue: boolean;
  /** Changes whenever the server marked something or took it back. Absent in an answer an older app saved. */
  rev?: number;
  /** Prayers of the running date that will not be marked (again). */
  handled?: { date: string; ids: PrayerId[] } | null;
}

/** One day's count in the analytics reply: the five that are Done, Kaza or excused. */
export interface SalatDayCount {
  date: string;
  completed: number;
  total: number;
  /** calendarData only: a log row exists for the day. */
  logged?: boolean;
}

/** One prayer's counts over the analytics window. */
export interface SalatPrayerStats {
  completed: number;
  kaza: number;
  missed: number;
  pending: number;
  mosque: number;
  jamat: number;
  tasbeeh: number;
  currentStreak: number;
  bestStreak: number;
}

/** `GET /api/salat/analytics` (web `SalatAnalytics`). `calendarData` is the last 90 prayer dates, whatever
 *  `days` is. The server counts everything; the app only draws it. */
export interface SalatAnalytics {
  periodDays: number;
  totalDays: number;
  totalPossiblePrayers: number;
  completedCount: number;
  kazaCount: number;
  missedCount: number;
  prayedTotal: number;
  mosqueCount: number;
  jamaatCount: number;
  homeCount: number;
  tasbeehCount: number;
  naflDays: number;
  fridayCount: number;
  jumuahAttendedCount: number;
  completionRate: number;
  currentStreak: number;
  bestStreak: number;
  perPrayer: Partial<Record<string, SalatPrayerStats>>;
  last7Days: SalatDayCount[];
  calendarData: SalatDayCount[];
  weeklyMosqueTrend: {
    weekStart: string;
    weekEnd: string;
    mosqueCount: number;
    prayedCount: number;
    rate: number;
  }[];
  byWeekday: Partial<
    Record<number, { completed: number; kaza: number; missed: number; total: number }>
  >;
  debtRepaidCount: number;
  missedReasons: Partial<Record<string, number>>;
}
