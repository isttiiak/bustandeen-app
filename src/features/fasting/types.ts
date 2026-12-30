// The fasting records as the server sends them (web `hooks/useFasting.ts`, backend `models/FastingLog.ts` and
// `services/fasting.service.ts`).

export const FASTING_CATEGORIES = ['qada', 'kaffarah', 'nadhr', 'voluntary', 'ramadan'] as const;
export type FastingCategory = (typeof FASTING_CATEGORIES)[number];

export const VOLUNTARY_KINDS = [
  'mon_thu',
  'ayyam_bid',
  'arafah',
  'ashura',
  'shawwal_six',
  'muharram',
  'shaban',
  'dawud',
  'dhul_hijjah',
  'general',
] as const;
export type VoluntaryKind = (typeof VOLUNTARY_KINDS)[number];

export const FASTING_STATUSES = ['intended', 'completed', 'broken'] as const;
export type FastingStatus = (typeof FASTING_STATUSES)[number];

/** One day's fast. `date` is a fast date (core `fastDate`), never the counter day. */
export interface FastingLog {
  _id?: string;
  date: string;
  category: FastingCategory;
  voluntaryKind?: VoluntaryKind;
  vowId?: string;
  status: FastingStatus;
  /** Display label only (for example "14 Muḥarram 1448"); never read as a date. */
  hijri?: string;
  note?: string;
  /** Older rows: tarawih was kept on the fast's row. Newer marks are in `GET /tarawih`. */
  tarawih?: boolean;
}

export interface FastingVow {
  id: string;
  title: string;
  targetDays: number;
  completed: number;
}

/** How the 3 fasts of an oath are counted: the schools differ, so the person chooses. */
export type OathCount = 'in_a_row' | 'apart';

export interface KaffarahProfile {
  active: boolean;
  targetDays: number;
  /** First day whose fasts count. Without one the server cannot keep a finished kaffarah complete. */
  startDate?: string;
  oathCount?: OathCount;
}

export interface FastingSummary {
  profile: {
    qadaOwed: number;
    kaffarah: KaffarahProfile;
    vows: FastingVow[];
  };
  qadaCompleted: number;
  /** The dates of the make-up fasts kept since the list of missed dates begins (`logic/fastsToMakeUp.ts`). Absent from an
   *  older server or an older copy on the phone. */
  qadaDates?: string[];
  kaffarah: {
    /** Every kaffarah fast ever kept. */
    completed: number;
    currentRun: number;
    runStale: boolean;
    /** First day of the latest run, broken or not. Absent from an older copy on the phone. */
    runStart?: string | null;
  };
  stats: {
    total: number;
    thisMonth: number;
    last30: number;
    voluntaryTotal: number;
    monThuStreak: number;
    bestMonThuStreak: number;
    /** Fresh-start day these stats count from, or null. */
    since?: string | null;
  };
  recentLogs: FastingLog[];
}
