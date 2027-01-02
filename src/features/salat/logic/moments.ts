import type { PrayerId, PrayerStatus, SalatLog } from '../types';
import type { RowKind } from './display';
import { normaliseStatus } from './status';

// Which light a tap on a prayer gives (Home and the Salat tab). Pure. It is worked out from the person's own tap only:
// a mark that came from the server, from auto-mark or from another phone never gets here, so it plays nothing.

export type MomentKind =
  /** Done: the check is drawn and one ring of light leaves the point. */
  | 'done'
  /** Kaza is quiet: the check is drawn, and that is all. */
  | 'kaza'
  /** The mark was taken back: a short fade. */
  | 'undo';

export interface Moment {
  kind: MomentKind;
  /** This tap on Done was the last of the five: the light goes round the day. */
  all: boolean;
  /** The number of prayers done changes with it. */
  counts: boolean;
}

export const isDone = (s: PrayerStatus) => s === 'completed' || s === 'kaza';

export function momentOf(
  before: PrayerStatus,
  after: PrayerStatus,
  /** The other four are done, as the page shows them. */
  othersDone: boolean
): Moment | null {
  if (before === after) return null;
  const counts = isDone(before) !== isDone(after);
  if (after === 'completed') return { kind: 'done', all: counts && othersDone, counts };
  if (after === 'kaza') return { kind: 'kaza', all: false, counts };
  // A Miss has no movement, and neither has taking one back.
  if (after === 'missed' || !isDone(before)) return null;
  return { kind: 'undo', all: false, counts };
}

/** The moment of one planned mark, against the log as the page shows it. */
export const momentOfMark = (
  log: SalatLog | undefined,
  mark: { prayer: PrayerId; status: PrayerStatus },
  othersDone: boolean
): Moment | null =>
  momentOf(normaliseStatus(log?.prayers[mark.prayer]?.status), mark.status, othersDone);

/** All five were completed on another page: Home shows their light when it is opened, and no single mark moves. */
export const ALL_FIVE_LATER: Moment = { kind: 'done', all: true, counts: false };

/** The page already shows what was tapped. It does so once the mark is in the outbox, so nothing moves before that. */
export const hasLanded = (kind: MomentKind, shown: RowKind): boolean =>
  kind === 'undo' ? shown !== 'done' && shown !== 'kaza' : shown === kind;

/** All five: when the light starts along the day, and when it goes round the card and the words come. */
export const WAVE_AT = 900;
export const WAVE_MS = 1500;
export const ALL_AT = 1800;
