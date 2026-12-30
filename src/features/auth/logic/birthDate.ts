import { latinDigits } from '@/features/quran/logic/surahSearch';

const FIRST_YEAR = 1900;

/** The date of the three numbers as typed, in Bangla digits too: YYYY-MM-DD, or null when it is not a day that has been.
 *  `today`: the calendar day. */
export function birthDateOf(
  typed: { day: string; month: string; year: string },
  today: string
): string | null {
  const [d, m, y] = [typed.day, typed.month, typed.year].map((v) => {
    const s = latinDigits(v.trim());
    return /^\d{1,4}$/.test(s) ? Number(s) : NaN;
  }) as [number, number, number];
  if (!(y >= FIRST_YEAR)) return null;
  const at = new Date(Date.UTC(y, m - 1, d));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null;
  const day = at.toISOString().slice(0, 10);
  return day <= today ? day : null;
}
