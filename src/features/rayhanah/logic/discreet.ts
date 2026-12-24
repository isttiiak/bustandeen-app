import type { RowKind } from '@/features/salat/logic/display';

// Discreet mode is for a shared phone (web `hooks/useDiscreet.ts`): nothing outside her own Rayhanah pages may say or
// hint at her days. An excused prayer looks like an ordinary one that is done, from the moment its time begins: five of
// them done at noon would be a hint too. It is only how it is drawn: nothing is saved as prayed. A FAST is never drawn
// as done, because the fasts of Ramadan are made up later.

/** How an excused prayer is drawn, from the kind it would have without her days. */
export const discreetKind = (kind: RowKind): RowKind => (kind === 'locked' ? 'locked' : 'done');

/** A day's settled prayers as they may be shown to others. The server leaves a wholly excused day at what she logged,
 *  so it is five here (today, those begun); a day with only some excused counts them from its start, so one whose time
 *  has not come is left out. */
export function shownCount(
  date: string,
  completed: number,
  her: {
    /** Her wholly excused days. */
    whole: ReadonlySet<string>;
    /** Today's prayer date, how many of its prayers have begun, and how many of the excused ones have not. */
    today: string;
    begun: number;
    waiting: number;
  }
): number {
  if (her.whole.has(date)) return date === her.today ? her.begun : 5;
  return date === her.today ? Math.max(0, completed - her.waiting) : completed;
}
