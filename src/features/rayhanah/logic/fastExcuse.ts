import type { RayhanahExcuse } from '../api/excused';

// Whether her days excuse the fast of a date (web `utils/rayhanahState.ts`, v5.237.0). Worked out on screen only: never
// stored, logged or sent (rule 7).

type Excuse = Pick<RayhanahExcuse, 'intervals' | 'active' | 'fastEpisodes'>;
type Running = Pick<RayhanahExcuse, 'activeStart' | 'lastExcusedDay'>;

/** Whether the running period excuses this date. Once she has chosen her last excused day, the days after it are
 *  ordinary ones, although she goes on noting the bleeding (web `activeExcuses`). */
export function runningExcuses({ activeStart, lastExcusedDay }: Running, day: string): boolean {
  if (activeStart === null || day < activeStart) return false;
  return lastExcusedDay === null || day <= lastExcusedDay;
}

/** Whether a period took the FAST of this date (web `takesFast`). The server leaves out the day a period began after
 *  Maghrib, whose fast had ended by then. An older server sends no list: then a day inside an episode, the running one
 *  up to `today`; one with no end that is not running counts only its first day. */
export function isFastExcused(excuse: Excuse | undefined, day: string, today: string): boolean {
  if (!excuse) return false;
  if (excuse.fastEpisodes)
    return excuse.fastEpisodes.some(({ from, to }) => from <= day && day <= (to ?? today));
  return excuse.intervals.some(({ start, end }) => {
    const last = end ?? (excuse.active ? today : start);
    return start <= day && day <= last;
  });
}

/** Whether the RUNNING period takes the fast of this date, tomorrow's too: the rest card in place of the log (web
 *  `restsFromFast`). */
export function restsFromFast(excuse: Excuse & Running, day: string): boolean {
  if (!runningExcuses(excuse, day)) return false;
  return day !== excuse.activeStart || isFastExcused(excuse, day, day);
}
