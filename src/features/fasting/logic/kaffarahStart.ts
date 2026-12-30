import type { FastingSummary } from '../types';

/**
 * The first day suggested for a kaffarah of `days` days (web `utils/kaffarahStart.ts`); the person confirms or changes it.
 * Running already: its own first day, else that of the latest run. Stopped before it was finished: the same, so that it can
 * go on. Anything else is a new kaffarah and begins today: a finished one, or one of the other kind, must not count for it.
 */
export function kaffarahStart(
  summary: Pick<FastingSummary, 'profile' | 'kaffarah'>,
  days: number,
  /** Core `fastDate`. */
  today: string
): { date: string; fromLog: boolean } {
  const fresh = { date: today, fromLog: false };
  const { active, startDate, targetDays } = summary.profile.kaffarah;
  if (targetDays !== days) return fresh;
  const { currentRun, runStart } = summary.kaffarah;
  if (!active && (currentRun === 0 || currentRun >= days)) return fresh;
  if (startDate) return { date: startDate, fromLog: false };
  return runStart ? { date: runStart, fromLog: true } : fresh;
}
