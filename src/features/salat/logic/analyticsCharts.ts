import type { ColorName } from '@/theme/tokens';

import type { SalatAnalytics, SalatDayCount } from '../types';

// The patterns, kaza and journey parts of Salat analytics (web `SalatAnalyticsPatterns`, `SalatKazaAnalytics`,
// `KazaDebtChart`, `MosqueTrendChart`, `SalatPrayerCalendar`, `SalatJourneyView`, `utils/resetTracker.ts`,
// v5.203.1). Pure layout over what the server counted.

/** The Islamic week, Friday first, as JS weekday numbers (how the server keys `byWeekday`). */
export const FRI_FIRST = [5, 6, 0, 1, 2, 3, 4] as const;

/** One weekday bar: the share prayed (Done + Kaza), its height in percent and its strength. */
export function weekdayBars(byWeekday: SalatAnalytics['byWeekday']) {
  return FRI_FIRST.map((jsDay) => {
    const w = byWeekday[jsDay] ?? { completed: 0, kaza: 0, missed: 0, total: 0 };
    const has = w.total > 0;
    const pct = has ? Math.round(((w.completed + w.kaza) / w.total) * 100) : 0;
    return {
      jsDay,
      has,
      pct,
      height: has ? Math.max(6, pct) : 4,
      opacity: has ? 0.5 + (pct / 100) * 0.5 : 0.15,
    };
  });
}

/** "How you prayed": Done, Kaza and kaza paid back, or null when all are 0. */
export function howPrayed(
  data: Pick<SalatAnalytics, 'completedCount' | 'kazaCount' | 'debtRepaidCount'>
): { done: number; kaza: number; repaid: number; total: number } | null {
  const done = data.completedCount;
  const kaza = data.kazaCount;
  const repaid = data.debtRepaidCount ?? 0;
  const total = done + kaza + repaid;
  return total > 0 ? { done, kaza, repaid, total } : null;
}

/** The missed reasons the person picked, most first. */
export const missedReasons = (reasons: SalatAnalytics['missedReasons'] | undefined) =>
  Object.entries(reasons ?? {})
    .filter((e): e is [string, number] => (e[1] ?? 0) > 0)
    .sort(([, a], [, b]) => b - a);

/** A round top for the kaza chart's y-axis (5, then 1 / 2 / 2.5 / 5 / 10 times a power of ten). */
export function niceCeil(max: number): number {
  if (max <= 5) return 5;
  const mag = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * mag >= max) return step * mag;
  return 10 * mag;
}

/** A chart bucket: a day (short windows) or up to 12 equal steps; the server picks. */
export interface Bucket {
  weekStart: string;
  weekEnd: string;
}

export interface DebtBucket extends Bucket {
  accumulated: number;
  paidBack: number;
}

export interface MosqueBucket extends Bucket {
  mosqueCount: number;
  prayedCount: number;
  rate: number;
}

/** Shows the kaza chart: some bucket added or paid back a prayer. */
export const hasDebtMoves = (rows: readonly DebtBucket[] | undefined): rows is DebtBucket[] =>
  !!rows?.some((w) => w.accumulated > 0 || w.paidBack > 0);

export interface ChartBox {
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
}

/** Grouped bars: added (red) next to paid back (green) per bucket, on a 0 / half / top axis. */
export function debtChart(rows: readonly DebtBucket[], box: ChartBox) {
  const { width, height, pad } = box;
  const yMax = niceCeil(Math.max(...rows.map((r) => Math.max(r.accumulated, r.paidBack)), 1));
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const groupW = innerW / rows.length;
  const barW = Math.min(16, groupW * 0.32);
  const gap = 3;
  const base = pad.top + innerH;
  return {
    barW,
    groupW,
    base,
    groups: rows.map((r, i) => {
      const cx = pad.left + i * groupW + groupW / 2;
      const accH = (r.accumulated / yMax) * innerH;
      const paidH = (r.paidBack / yMax) * innerH;
      return { ...r, cx, accX: cx - barW - gap / 2, accH, paidX: cx + gap / 2, paidH };
    }),
    ticks: [0, 0.5, 1].map((f) => ({ y: base - f * innerH, value: Math.round(f * yMax) })),
  };
}

/** A smooth curve through the points (Catmull-Rom as cubic Béziers), as on the website. `yRange` keeps the
 *  control points inside the plot, so a flat 0% run next to a rise does not dip below the axis. */
export function smoothPath(
  pts: readonly { x: number; y: number }[],
  yRange?: readonly [number, number]
): string {
  const cy = (y: number) => (yRange ? Math.min(yRange[1], Math.max(yRange[0], y)) : y);
  const first = pts[0];
  if (!first) return '';
  let d = `M ${first.x} ${first.y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i]!;
    const p0 = pts[i - 1] ?? p1;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    d += ` C ${p1.x + (p2.x - p0.x) / 6} ${cy(p1.y + (p2.y - p0.y) / 6)}, ${p2.x - (p3.x - p1.x) / 6} ${cy(p2.y - (p3.y - p1.y) / 6)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/** The mosque line: the share at the mosque, 0 to 100, with its filled area below. */
export function mosqueChart(rows: readonly MosqueBucket[], box: ChartBox) {
  const { width, height, pad } = box;
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const base = pad.top + innerH;
  const stepX = rows.length > 1 ? innerW / (rows.length - 1) : 0;
  const pts = rows.map((r, i) => ({
    x: pad.left + i * stepX,
    y: base - (Math.min(100, Math.max(0, r.rate)) / 100) * innerH,
  }));
  const line = smoothPath(pts, [pad.top, base]);
  const last = pts[pts.length - 1];
  const area = last ? `${line} L ${last.x} ${base} L ${pts[0]!.x} ${base} Z` : '';
  return {
    pts,
    line,
    area,
    base,
    stepX,
    ticks: [0, 25, 50, 75, 100].map((v) => ({ y: base - (v / 100) * innerH, value: v })),
  };
}

/** Which x-axis labels to draw: about eight, and always the last (it ends on today). A label that would run
 *  into the last one (`room` px before it) is left out. */
export const showsLabel = (i: number, count: number, x?: number, lastX?: number, room = 0) =>
  i === count - 1 ||
  (i % Math.max(1, Math.ceil(count / 8)) === 0 &&
    (x == null || lastX == null || lastX - x >= room));

/** The heatmap: Friday-first weeks of the server's 90 days (null before the first day). */
export function calendarWeeks(days: readonly SalatDayCount[]): (SalatDayCount | null)[][] {
  const first = days[0];
  if (!first) return [];
  const lead = (weekdayOf(first.date) + 2) % 7; // Fri = 0 ... Thu = 6
  const padded = [...Array<null>(lead).fill(null), ...days];
  const weeks: (SalatDayCount | null)[][] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));
  return weeks;
}

/** The column each month starts in, for the labels over the heatmap. */
export function monthStarts(days: readonly SalatDayCount[]): { date: string; week: number }[] {
  const first = days[0];
  if (!first) return [];
  const lead = (weekdayOf(first.date) + 2) % 7;
  const out: { date: string; week: number }[] = [];
  let last = '';
  days.forEach((d, i) => {
    const month = d.date.slice(0, 7);
    if (month !== last) out.push({ date: d.date, week: Math.floor((lead + i) / 7) });
    last = month;
  });
  return out;
}

const weekdayOf = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

/** A heatmap cell's colour and strength by prayers prayed (web `calendarCellClass`); none when not logged. */
export function heatCell(completed: number, logged: boolean): { color: ColorName; fill: number } {
  if (!logged) return { color: 'ink', fill: 0.06 };
  if (completed <= 0) return { color: 'data-none', fill: 0.3 };
  if (completed === 1) return { color: 'data-low', fill: 0.35 };
  if (completed === 2) return { color: 'data-mid', fill: 0.35 };
  if (completed === 3) return { color: 'data-mid', fill: 0.55 };
  if (completed === 4) return { color: 'data-good', fill: 0.45 };
  return { color: 'data-good', fill: 0.75 };
}

export interface JourneyPhase {
  index: number;
  from: string;
  /** null: the current phase. */
  to: string | null;
  days: number;
  /** Done and Kaza together. */
  done: number;
  missed: number;
  kaza: number;
  completionRate: number;
  resetNote: string | null;
}

/** A phase's bar: on time (Done without Kaza), Kaza and Miss in percent of its prayers. */
export function phaseShares(p: Pick<JourneyPhase, 'days' | 'done' | 'kaza' | 'missed'>) {
  const all = p.days * 5;
  const onTime = p.done - p.kaza;
  if (all <= 0) return { onTime, onTimePct: 0, kazaPct: 0, missedPct: 0 };
  return {
    onTime,
    onTimePct: (onTime / all) * 100,
    kazaPct: (p.kaza / all) * 100,
    missedPct: (p.missed / all) * 100,
  };
}

/** `GET /api/stats/resets` (web `useStatsResets`): fresh starts per area and Kaza debt resets. */
export interface ResetEntry {
  date: string;
  note: string;
  resetAt: string;
  /** Made by "Reset all stats". */
  all?: boolean;
  /** kaza only: prayers owed just before the reset. */
  owedBefore?: number;
}
export interface AreaReset {
  date: string | null;
  history: ResetEntry[];
}
export type StatsResets = Partial<
  Record<'zikr' | 'salat' | 'fasting' | 'quran' | 'kaza', AreaReset>
>;

/** One area's resets, newest first (web `areaResets`). */
export const areaResets = (resets: StatsResets | undefined, area: 'salat' | 'kaza'): ResetEntry[] =>
  [...(resets?.[area]?.history ?? [])].sort(
    (a, b) => Date.parse(b.resetAt) - Date.parse(a.resetAt)
  );

/** Kaza insights (`GET /api/salat/debt/insights`), from the itemized kaza ledger. */
export interface KazaInsights {
  oldestOwed: { prayer: string; missedDate: string } | null;
  avgPayoffDays: number | null;
  itemizedOwedCount: number;
  itemizedPaidCount: number;
  perPrayer: Partial<
    Record<
      string,
      {
        owedCount: number;
        oldestOwedDate: string | null;
        avgPayoffDays: number | null;
        paidCount: number;
      }
    >
  >;
}

/** How a missed day is followed (`GET /api/salat/bounce-back`). */
export interface BounceBack {
  available: boolean;
  afterSlipRate: number | null;
  afterFullRate: number | null;
  afterSlipDays: number;
  afterFullDays: number;
}
