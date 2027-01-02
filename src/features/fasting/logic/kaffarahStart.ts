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

/** A running kaffarah that the person began in an older app, with fasts but no first day: the server then shows a finished
 *  one as 0 again after a day without a fast, and only the person can say when it began. */
export const needsFirstDay = ({
  profile,
  kaffarah,
}: Pick<FastingSummary, 'profile' | 'kaffarah'>): boolean =>
  profile.kaffarah.active && !profile.kaffarah.startDate && !!kaffarah.runStart;
