// The fasts still to be made up, by the website's rule (web `utils/fastsToMakeUp.ts`, v5.237.0): the days her periods
// took in Ramadan, worked out from the periods, and the number she entered herself for her other fasts (earlier years,
// illness, travel). Nothing is added to a counter: when a period is corrected or removed, the list follows. It is worked
// out on the phone, because only the phone knows her Hijri dates; never stored, logged or sent (CLAUDE.md rule 7).

import { addDays } from '@/lib/days';

/** The list begins with Ramadan 1448. Fasts of earlier years are the number she entered. The server uses the same day. */
export const FIRST_FAST_LIST_DAY = '2027-02-01';

/** The days on which a period took the fast; `to` is null while she is excused now. */
export interface FastEpisode {
  from: string;
  to: string | null;
}

/** A period that began after Maghrib leaves that day its fast, unless she said that she did not complete it (server
 *  `getFastEpisodes`): with that answer still on the phone, the day is added here. */
export const withBrokenStarts = (
  episodes: readonly FastEpisode[],
  lateStarts: readonly string[],
  broken: (day: string) => boolean
): FastEpisode[] =>
  episodes.map((ep) => {
    const day = addDays(ep.from, -1);
    return lateStarts.includes(day) && broken(day) ? { ...ep, from: day } : ep;
  });

export interface FastsToMakeUp {
  /** The missed days of Ramadan, oldest first. */
  dates: { date: string; done: boolean }[];
  /** The number she entered, and how many of it are left. */
  entered: number;
  enteredLeft: number;
  owed: number;
  left: number;
}

export function fastsToMakeUp({
  episodes,
  entered,
  madeUp,
  madeUpDates,
  today,
  inRamadan,
  running = true,
}: {
  episodes: readonly FastEpisode[];
  entered: number;
  /** All make-up fasts kept, and the dates of those kept since `FIRST_FAST_LIST_DAY`. */
  madeUp: number;
  madeUpDates: readonly string[];
  /** The fast date. */
  today: string;
  inRamadan: (ymd: string) => boolean;
  /** false leaves out a period that is still going on. */
  running?: boolean;
}): FastsToMakeUp {
  const missed = new Set<string>();
  for (const ep of episodes) {
    if (ep.to === null && !running) continue;
    const last = ep.to === null || ep.to > today ? today : ep.to;
    const first = ep.from < FIRST_FAST_LIST_DAY ? FIRST_FAST_LIST_DAY : ep.from;
    for (let day = first; day <= last; day = addDays(day, 1)) if (inRamadan(day)) missed.add(day);
  }
  const dates = [...missed].sort().map((date) => ({ date, done: false }));

  // The entered number first, then the oldest date. A fast cannot make up a day that came after it.
  let enteredLeft = Math.max(0, entered - Math.max(0, madeUp - madeUpDates.length));
  for (const kept of [...madeUpDates].sort()) {
    if (enteredLeft > 0) {
      enteredLeft--;
      continue;
    }
    const oldest = dates.find((d) => !d.done && d.date < kept);
    if (oldest) oldest.done = true;
  }
  return {
    dates,
    entered,
    enteredLeft,
    owed: entered + dates.length,
    left: enteredLeft + dates.filter((d) => !d.done).length,
  };
}
