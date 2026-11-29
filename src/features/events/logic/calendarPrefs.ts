import type { Lang } from '@/lib/i18n';
import type { PREF_KEYS } from '@/lib/prefs';

import { weekOf, type DayEvent, type GridKind } from '../data/source';

// The calendar's settings: the website's keys, values and fallbacks (web `utils/calendarPrefs.ts`), so
// preference sync (P2-14) can carry them unchanged.

export type CalendarKind = 'greg' | 'hijri' | 'bn';
export const CALENDAR_KINDS: readonly CalendarKind[] = ['greg', 'hijri', 'bn'];

/** The stored strings, by preference. */
export type RawCalendarPrefs = Partial<
  Record<Extract<keyof typeof PREF_KEYS, `calendar${string}`>, string>
>;

export interface CalendarPrefs {
  /** 1 to 3 calendars, in the order a day shows them. */
  layers: CalendarKind[];
  /** The calendars a grid can follow: English and Hijri, when on. */
  gridKinds: GridKind[];
  grid: GridKind;
  /** 0 = Sunday ... 6 = Saturday */
  weekStart: number;
  weekend: readonly number[];
  show: Record<DayEvent['type'], boolean>;
}

/** The stored names of the kinds of day. */
const SHOWS: readonly (readonly [DayEvent['type'], string])[] = [
  ['islamic', 'islamic'],
  ['holiday', 'holidays'],
  ['national', 'national'],
];

/**
 * English and Hijri (the website's default); the Bengali calendar too in Bangladesh or when the app is in
 * Bangla, until the user chooses (owner, 2026-11-29).
 */
export function defaultLayers(country: string | null, lang: Lang): CalendarKind[] {
  return country === 'BD' || lang === 'bn' ? ['greg', 'hijri', 'bn'] : ['greg', 'hijri'];
}

const kinds = (raw: string | undefined): CalendarKind[] => [
  ...new Set(
    (raw ?? '')
      .split(',')
      .filter((k): k is CalendarKind => (CALENDAR_KINDS as readonly string[]).includes(k))
  ),
];

function parseDays(raw: string | undefined): number[] | null {
  if (raw === undefined) return null;
  if (raw === '') return [];
  const days = raw.split(',').map(Number);
  return days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) ? [...new Set(days)] : null;
}

/** The settings in force. Anything unusable gives the default; at least one calendar stays. */
export function readCalendarPrefs(
  raw: RawCalendarPrefs,
  country: string | null,
  lang: Lang
): CalendarPrefs {
  const week = weekOf(country);
  const stored = kinds(raw.calendarLayers);
  const layers = stored.length > 0 ? stored : defaultLayers(country, lang);
  const gridKinds = layers.filter((k): k is GridKind => k !== 'bn');
  const asked = raw.calendarGrid;
  const start = raw.calendarWeekStart === undefined ? NaN : Number(raw.calendarWeekStart);
  const shown = raw.calendarShow?.split(',');
  const show = { islamic: true, holiday: true, national: true };
  if (shown) for (const [type, name] of SHOWS) show[type] = shown.includes(name);
  return {
    layers,
    gridKinds,
    grid:
      (asked === 'greg' || asked === 'hijri') && gridKinds.includes(asked)
        ? asked
        : (gridKinds[0] ?? 'greg'),
    weekStart: Number.isInteger(start) && start >= 0 && start <= 6 ? start : week.weekStart,
    weekend: parseDays(raw.calendarWeekend) ?? week.weekend,
    show,
  };
}

/** The stored strings for a change. */
export function writeCalendarPrefs(
  change: Partial<Omit<CalendarPrefs, 'gridKinds'>>
): RawCalendarPrefs {
  return {
    ...(change.layers?.length
      ? { calendarLayers: kinds(change.layers.join(',')).join(',') }
      : null),
    ...(change.grid ? { calendarGrid: change.grid } : null),
    ...(change.weekStart !== undefined ? { calendarWeekStart: String(change.weekStart) } : null),
    ...(change.weekend
      ? { calendarWeekend: [...new Set(change.weekend)].sort((a, b) => a - b).join(',') }
      : null),
    ...(change.show
      ? {
          calendarShow: SHOWS.filter(([type]) => change.show?.[type])
            .map(([, name]) => name)
            .join(','),
        }
      : null),
  };
}

/** Turns a calendar on (at the end) or off; the last one stays on. */
export function toggleLayer(layers: readonly CalendarKind[], k: CalendarKind): CalendarKind[] {
  if (!layers.includes(k)) return [...layers, k];
  return layers.length === 1 ? [...layers] : layers.filter((x) => x !== k);
}

/** Moves a calendar one place up (-1) or down (1). */
export function moveLayer(
  layers: readonly CalendarKind[],
  k: CalendarKind,
  by: -1 | 1
): CalendarKind[] {
  const out = [...layers];
  const i = out.indexOf(k);
  const other = out[i + by];
  if (i < 0 || other === undefined) return out;
  out[i + by] = k;
  out[i] = other;
  return out;
}
