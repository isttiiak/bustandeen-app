import { isMilestone } from './target';

// The counter's haptics map (P5-06), one place for the counter and full-screen mode. Web parity
// (pages/ZikrCounter.tsx onIncrement): a short pulse on every tap; without a target a distinct pattern at each
// 33, 66 and 99 (2, 3 and 4 pulses; 99 wins over 66 at 198); with a target only the end of a set is marked,
// and that mark replaces the tap pulse. The app adds one moment the web celebrates on screen: today's total first
// reaching the daily goal.

export type CountHaptic =
  /** The light tick of a plain count. */
  | { kind: 'tick' }
  /** A milestone without a target: `pulses` medium taps in a row. */
  | { kind: 'milestone'; pulses: 2 | 3 | 4 }
  /** A completed set, or the daily goal reached. */
  | { kind: 'success' };

export function countHaptic({
  after,
  targetOn,
  setDone,
  goalReached,
}: {
  /** The zikr's count after this tap. */
  after: number;
  targetOn: boolean;
  /** This tap completes a target set. */
  setDone: boolean;
  /** This tap first takes today's total to the daily goal. */
  goalReached: boolean;
}): CountHaptic {
  if (setDone || goalReached) return { kind: 'success' };
  if (!targetOn && isMilestone(after)) {
    return { kind: 'milestone', pulses: after % 99 === 0 ? 4 : after % 66 === 0 ? 3 : 2 };
  }
  return { kind: 'tick' };
}
