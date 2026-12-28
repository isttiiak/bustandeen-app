import { fastDate } from '@bustandeen/core';
import { useMemo } from 'react';

import { hijriOfDay } from '@/features/hijri/logic/inputs';
import { useHijriRev } from '@/features/hijri/store';
import { useDiscreet, useFastEpisodes } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { prefStore } from '@/lib/prefs';

import { fastsToMakeUp, withBrokenStarts, type FastsToMakeUp } from '../logic/fastsToMakeUp';
import { useFastingSummary } from './useFastingReads';
import { useFastingWrites } from './useFastingWrites';

const RAMADAN = 9;

export interface ShownFasts extends FastsToMakeUp {
  /** false until both answers are here: before that the number is not the whole one, so no number is shown. */
  known: boolean;
  /** Days of Ramadan her periods took, as they may be named: none in discreet mode. */
  fromPeriods: number;
  /** The same with another entered number, while it is being typed. */
  withEntered: (entered: number) => FastsToMakeUp;
}

/** The fasts still to be made up, for every screen that shows the number (web `useFastsToMakeUp`). For everyone but a
 *  sister it is the entered number alone. Discreet mode leaves out a period that is still going on: a number that grows
 *  by one each day would tell. Not on her own page (`ownPage`), which hides nothing. */
export function useFastsToMakeUp(now: Date, { ownPage = false } = {}): ShownFasts {
  const { data: summary } = useFastingSummary(now);
  const { episodes: read, lateStarts, known } = useFastEpisodes();
  const { ops } = useFastingWrites();
  const hidden = useDiscreet();
  const discreet = hidden && !ownPage;
  const rev = useHijriRev();
  const today = fastDate(now);
  return useMemo(
    () => {
      const episodes = withBrokenStarts(read, lateStarts, (day) => {
        const last = ops.findLast((o) => o.kind !== 'tarawih' && o.body.date === day);
        return last?.kind === 'log' && last.body.status === 'broken';
      });
      const withEntered = (entered: number) =>
        fastsToMakeUp({
          episodes,
          entered,
          madeUp: summary?.qadaCompleted ?? 0,
          madeUpDates: summary?.qadaDates ?? [],
          today,
          inRamadan: (day) => hijriOfDay(day, prefStore).month === RAMADAN,
          running: !discreet,
        });
      const fasts = withEntered(summary?.profile.qadaOwed ?? 0);
      return {
        ...fasts,
        known: !!summary && known,
        fromPeriods: discreet ? 0 : fasts.dates.length,
        withEntered,
      };
    },
    // `rev`: a new moon record or Hijri choice changes which days were Ramadan; they are read from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [summary, read, lateStarts, ops, known, discreet, today, rev]
  );
}
