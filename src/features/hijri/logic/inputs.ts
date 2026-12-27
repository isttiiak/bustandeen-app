import {
  clampOffset,
  resolveHijriDay,
  type HijriDaySource,
  type HijriInputs,
  type MoonSightingRecord,
} from '@bustandeen/core';

import { PREF_KEYS, type PrefStore } from '@/lib/prefs';

import {
  isDisputedEid,
  mayBeUnansweredEid,
  parseAnswers,
  withAnswers,
  type PersonInputs,
} from './answers';

// The Hijri date's inputs on this phone, under the website's keys and rules (web `utils/islamicCalendar.ts`,
// T4.1). In this order the first that applies wins: the person's own -2 to +2, then their country's
// moon-sighting records ("Automatic"), then plain Umm al-Qura. Core's `resolveHijriDay` applies the order;
// this file only stores and reads what it needs. App only: where nobody enters the country's announcements, the
// person's answers (`answers.ts`) come before all three. Nothing here leaves the phone.

/** The person's own offset; used only when they chose it (`isHijriManual`). */
export function readUserOffset(store: PrefStore): number {
  return clampOffset(parseInt(store.getString(PREF_KEYS.hijriOffset) ?? '0', 10));
}

/** '1' = chose their own offset, '0' = Automatic. Absent on devices from before T4.1: a non-zero offset counts as
 *  chosen (0 was the default), as on the website. */
export function isHijriManual(store: PrefStore): boolean {
  const raw = store.getString(PREF_KEYS.hijriManual);
  if (raw === '1') return true;
  if (raw === '0') return false;
  return readUserOffset(store) !== 0;
}

/** The cached records, keeping only well-formed ones (web `readMoonSightingCache`). */
export function parseRecords(raw: string | undefined): MoonSightingRecord[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is MoonSightingRecord =>
        !!r &&
        typeof r === 'object' &&
        typeof (r as MoonSightingRecord).country === 'string' &&
        typeof (r as MoonSightingRecord).startDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test((r as MoonSightingRecord).startDate) &&
        typeof (r as MoonSightingRecord).hijriYear === 'number' &&
        typeof (r as MoonSightingRecord).hijriMonth === 'number'
    );
  } catch {
    return [];
  }
}

/** What the website also has: the choice, the country and its entered announcements, without the person's answers. */
export function readStoredInputs(store: PrefStore): HijriInputs {
  return {
    manual: isHijriManual(store),
    userOffset: readUserOffset(store),
    country: store.getString(PREF_KEYS.hijriCountry) ?? null,
    records: parseRecords(store.getString(PREF_KEYS.moonSighting)),
  };
}

/** Everything the Hijri date depends on besides the day, read once. */
export function readHijriInputs(store: PrefStore): PersonInputs {
  return withAnswers(
    readStoredInputs(store),
    parseAnswers(store.getString(PREF_KEYS.hijriAnswers))
  );
}

/** Whether a day is announced as Eid or Tashrīq beside the person's answer, and they have not chosen (`isDisputedEid`). */
export function readDisputedEid(store: PrefStore): (day: string) => boolean {
  const stored = readStoredInputs(store);
  const answers = parseAnswers(store.getString(PREF_KEYS.hijriAnswers));
  return (day) => isDisputedEid(stored, answers, day);
}

/** Whether a day may be one on which nobody fasts although the person's dates say otherwise: announced so beside an answer
 *  that does not fit (`isDisputedEid`), or not answered yet (`mayBeUnansweredEid`). */
export function readUnsettledEid(store: PrefStore): (day: string) => boolean {
  const stored = readStoredInputs(store);
  const answers = parseAnswers(store.getString(PREF_KEYS.hijriAnswers));
  const inputs = withAnswers(stored, answers);
  return (day) => isDisputedEid(stored, answers, day) || mayBeUnansweredEid(inputs, day);
}

/** Stores one input (null removes it); true only when the stored value changed. */
export function writeHijriInput(
  store: PrefStore,
  key: (typeof PREF_KEYS)[keyof typeof PREF_KEYS],
  value: string | null
): boolean {
  if ((store.getString(key) ?? null) === value) return false;
  if (value === null) store.remove(key);
  else store.setString(key, value);
  return true;
}

/** The server's copy at sign-in (`/auth/verify`: `hijriOffset`, `hijriManual`), as the website's
 *  `syncHijriFromServer`. True when anything changed. */
export function applyServerHijri(store: PrefStore, user: unknown): boolean {
  if (typeof user !== 'object' || user === null) return false;
  const { hijriOffset, hijriManual } = user as { hijriOffset?: unknown; hijriManual?: unknown };
  if (typeof hijriOffset !== 'number') return false;
  let changed = writeHijriInput(store, PREF_KEYS.hijriOffset, String(clampOffset(hijriOffset)));
  if (typeof hijriManual === 'boolean') {
    changed = writeHijriInput(store, PREF_KEYS.hijriManual, hijriManual ? '1' : '0') || changed;
  }
  return changed;
}

/** The person's own -2 to +2 (web `setHijriAdjustment`), or Automatic for null (web `setHijriAutomatic`: the
 *  offset back to 0, not chosen). True when anything changed. */
export function applyHijriChoice(store: PrefStore, days: number | null): boolean {
  const offset = days === null ? '0' : String(clampOffset(days));
  let changed = writeHijriInput(store, PREF_KEYS.hijriOffset, offset);
  changed = writeHijriInput(store, PREF_KEYS.hijriManual, days === null ? '0' : '1') || changed;
  return changed;
}

/** The current choice: the person's offset, or null for Automatic. */
export function readHijriChoice(store: PrefStore): number | null {
  return isHijriManual(store) ? readUserOffset(store) : null;
}

/** The Hijri date of a given day by the person's choices (web `getHijriDate`): their offset, else the
 *  country's moon-sighting records on Automatic, else plain Umm al-Qura. */
export function hijriOfDay(day: string, store: PrefStore): HijriDaySource['hijri'] {
  return resolveHijriDay({ ...readHijriInputs(store), day }).hijri;
}
