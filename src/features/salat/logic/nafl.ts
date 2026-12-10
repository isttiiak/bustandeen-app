import type { IconName } from '@/ui/Icon';

import type { NaflEntry, NaflType } from '../types';

// The day's sunnah/nafl prayers (web `hooks/useSalatLog.ts` `NAFL_TYPE_META`, `components/salat/salatParts.tsx`
// and `useSalatNaflDebt.ts`, v5.203.1). The rules are the web's, moved over as plain functions; the screen sends
// what they return through the outbox. The web's "about" notes (hadith quotes) are not carried (rule 3).

export const MIN_RAKAT = 2;
export const MAX_RAKAT = 200;

export interface NaflTypeMeta {
  id: NaflType;
  icon: IconName;
  defaultRakat: number;
  /** A fixed count: no − and + (web `isFixed`, Awwabin). */
  fixed?: boolean;
}

/** In the web's order. Witr stays so an old mark still shows, but it is never offered (web `SELECTABLE_NAFL_TYPES`). */
export const NAFL_TYPES: readonly NaflTypeMeta[] = [
  { id: 'tahajjud', icon: 'moon', defaultRakat: 2 },
  { id: 'ishraq', icon: 'sun', defaultRakat: 2 },
  { id: 'duha', icon: 'sun', defaultRakat: 2 },
  { id: 'awwabin', icon: 'star', defaultRakat: 6, fixed: true },
  { id: 'witr', icon: 'moon', defaultRakat: 2 },
  { id: 'tahiyyat_wudu', icon: 'sparkles', defaultRakat: 2 },
  { id: 'tahiyyat_masjid', icon: 'mosque', defaultRakat: 2 },
  { id: 'hajat', icon: 'heart', defaultRakat: 2 },
  { id: 'istikharah', icon: 'compass', defaultRakat: 2 },
  { id: 'tarawih', icon: 'moon', defaultRakat: 8 },
];

export const naflMeta = (id: NaflType): NaflTypeMeta | undefined =>
  NAFL_TYPES.find((m) => m.id === id);

/** What the picker offers: never Witr; Tahajjud only when an older mark has it (it has its own card, by
 *  night); Tarawih only in Ramadan (the Islamic day, web `isRamadanNow`). */
export function naflChoices(chosen: readonly NaflType[], ramadan: boolean): NaflTypeMeta[] {
  return NAFL_TYPES.filter(
    (m) =>
      m.id !== 'witr' &&
      (m.id !== 'tahajjud' || chosen.includes('tahajjud')) &&
      (m.id !== 'tarawih' || ramadan)
  );
}

export const EMPTY_NAFL: NaflEntry = { completed: false, types: [], rakat: MIN_RAKAT };

/** Rakat per kind changed with − and + this visit (web `rakatOverrides`: not stored, the server keeps the sum). */
export type RakatOverrides = Readonly<Record<string, number>>;

export function typeRakat(type: NaflType, overrides: RakatOverrides): number {
  return overrides[type] ?? naflMeta(type)?.defaultRakat ?? MIN_RAKAT;
}

export function totalRakat(types: readonly NaflType[], overrides: RakatOverrides): number {
  return types.reduce((s, nt) => s + typeRakat(nt, overrides), 0);
}

/** What one nafl tap sends, and the overrides after it. */
export interface NaflPlan {
  vars: { completed: boolean; types: NaflType[]; rakat: number };
  overrides: RakatOverrides;
  /** The card opens on Done and closes on un-Done (web `setNaflExpanded`); undefined leaves it. */
  expand?: boolean;
}

/** "Mark done" / "Done" on the card (web `handleNaflToggle`). Un-marking clears the kinds and the overrides. */
export function planNaflToggle(entry: NaflEntry, overrides: RakatOverrides): NaflPlan {
  const completed = !entry.completed;
  const types = completed ? [...(entry.types ?? [])] : [];
  const rakat = completed && types.length > 0 ? totalRakat(types, overrides) : MIN_RAKAT;
  return {
    vars: { completed, types, rakat },
    overrides: completed ? overrides : {},
    expand: completed,
  };
}

/** A kind's tile (web `handleNaflTypeToggle`). */
export function planNaflType(
  entry: NaflEntry,
  type: NaflType,
  overrides: RakatOverrides
): NaflPlan {
  const current = entry.types ?? [];
  const adding = !current.includes(type);
  const types = adding ? [...current, type] : current.filter((nt) => nt !== type);
  const next = { ...overrides };
  if (!adding) delete next[type];
  return {
    vars: {
      completed: entry.completed,
      types,
      // The web counts the remaining kinds with the overrides of before the tap; the one removed is not among them.
      rakat: Math.max(MIN_RAKAT, totalRakat(types, overrides)),
    },
    overrides: next,
  };
}

/** − and + under a chosen kind, two rakat at a time (web `handleTypeRakat`). */
export function planTypeRakat(
  entry: NaflEntry,
  type: NaflType,
  delta: 1 | -1,
  overrides: RakatOverrides
): NaflPlan {
  const value = Math.max(MIN_RAKAT, typeRakat(type, overrides) + delta * 2);
  const next = { ...overrides, [type]: value };
  const types = [...(entry.types ?? [])];
  return {
    vars: { completed: entry.completed, types, rakat: totalRakat(types, next) },
    overrides: next,
  };
}
