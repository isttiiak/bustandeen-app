import type { PrayerId } from '../types';

// The kaza debt count edit (the website's `commitDebtEdit`, v5.203.1). Pure; the card calls it when a field loses
// focus. The server keeps the truth (D7): an exact count is a set, sent online only.

export const MAX_DEBT = 9999;

/** Bangla and Arabic-Indic digits to 0-9: the field shows the person's digits, and a keyboard may type them. */
function latinDigits(raw: string): string {
  return raw.replace(/[\u09E6-\u09EF\u0660-\u0669\u06F0-\u06F9]/g, (c) => {
    const code = c.charCodeAt(0);
    const zero = code >= 0x09e6 && code <= 0x09ef ? 0x09e6 : code <= 0x0669 ? 0x0660 : 0x06f0;
    return String(code - zero);
  });
}

/** What the person typed, as a whole count from 0 to 9999 (anything unreadable is 0, as on the website). */
export function clampDebt(raw: string): number {
  const n = parseInt(latinDigits(raw.trim()), 10);
  return Math.max(0, Math.min(MAX_DEBT, Number.isNaN(n) ? 0 : n));
}

export type DebtEditPlan =
  /** The same number: nothing is sent, even for a guest. */
  | { kind: 'none' }
  /** A guest: show the sign-in message. */
  | { kind: 'guest' }
  | { kind: 'set'; prayer: PrayerId; count: number };

export function planDebtEdit(
  prayer: PrayerId,
  current: number,
  raw: string,
  signedIn: boolean
): DebtEditPlan {
  const count = clampDebt(raw);
  if (count === current) return { kind: 'none' };
  if (!signedIn) return { kind: 'guest' };
  return { kind: 'set', prayer, count };
}

/** How long a debt record counts as new for the one-time "counting can be turned off" note (P4 question 2). */
export const NEW_RECORD_DAYS = 7;

/**
 * The one-time note on the tracker: shown to a signed-in person whose debt record is new (none yet, or started
 * within NEW_RECORD_DAYS) while counting is on, until they close it. Dates are YYYY-MM-DD prayer dates.
 */
export function showCountingNote(args: {
  signedIn: boolean;
  counting: boolean;
  since: string | null;
  today: string;
  seen: boolean;
}): boolean {
  const { signedIn, counting, since, today, seen } = args;
  if (!signedIn || !counting || seen) return false;
  if (since === null) return true;
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / 86_400_000;
  return days >= 0 && days < NEW_RECORD_DAYS;
}

/** The accounts on this phone that closed the note, as the pref stores them (a JSON list of uids). */
export function readNoteSeen(raw: string | undefined): string[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
