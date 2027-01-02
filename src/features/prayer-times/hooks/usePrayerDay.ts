import {
  calcPrayerTimes,
  calcPrayerTimesForDay,
  dayTimeline,
  placeYmd,
  type DayTimelineEntry,
  type PrayerTimesResult,
} from '@bustandeen/core';
import { useMemo } from 'react';

import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import type { StoredPlace } from '@/features/place/logic/places';

import { withFinalEnds } from '../logic/timeline';
import { usePrayerSettingsRev } from '../settingsStore';

export interface PrayerDay {
  place: StoredPlace;
  times: PrayerTimesResult;
  /** Core's day timeline, in time order. */
  entries: DayTimelineEntry[];
}

/**
 * The saved place's times and day timeline, from core (website `pages/PrayerTimes.tsx`). The times are worked out
 * again when the PLACE's calendar day changes (not the phone's), when the place, its zone map or the method /
 * ʿAṣr school change; the timeline also when Fajr passes (before Fajr it shows the night that is ending).
 * Null with no place, or where core has no times (a polar day).
 */
export function usePrayerDay(now: Date): PrayerDay | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  const placeDay = place ? placeYmd(place.latitude, place.longitude, now) : '';

  const times = useMemo(() => {
    if (!place) return null;
    try {
      return calcPrayerTimes(place.latitude, place.longitude, now);
    } catch {
      return null;
    }
    // Once per place day: `now` itself ticks every minute. `version` and `rev` are core's signals (zone map,
    // method and school), kept outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [place, placeDay, version, rev]);

  const beforeFajr = !!times && now < times.fajr;
  const entries = useMemo(
    () => (times && place ? withFinalEnds(dayTimeline(times, place, now), times, place, now) : []),
    // The timeline changes only with the times, the place and when Fajr passes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` is read for the before-Fajr night only
    [times, place, beforeFajr]
  );

  return place && times ? { place, times, entries } : null;
}

/** The times and timeline of another date at the saved place, from core. `day` null: not worked out. */
export function useOtherPrayerDay(day: string | null): PrayerDay | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  return useMemo(() => {
    if (!place || !day) return null;
    try {
      const times = calcPrayerTimesForDay(place.latitude, place.longitude, day);
      if (Number.isNaN(+times.fajr) || Number.isNaN(+times.maghrib)) return null;
      // Asked at its noon, the timeline is the date's own: before Fajr core gives the night that is ending.
      const noon = times.dhuhr;
      const entries = withFinalEnds(dayTimeline(times, place, noon), times, place, noon);
      return { place, times, entries };
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` and `rev` are core's signals, as above
  }, [place, day, version, rev]);
}
