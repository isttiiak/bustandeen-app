import {
  calcPrayerTimesForDay,
  calendarDays,
  formatTime,
  type DayResolver,
  type HijriInputs,
} from '@bustandeen/core';
import { useMemo } from 'react';

import { readHijriInputs } from '@/features/hijri/logic/inputs';
import { useHijriRev } from '@/features/hijri/store';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { prefStore } from '@/lib/prefs';

import { DEFAULT_COUNTRY } from '../data/source';

/** The person's Hijri inputs, read again when one of them changes (their own adjustment, a new announcement, the
 *  place's country). */
function useHijriInputs(): HijriInputs {
  const r = useHijriRev();
  // `r` is the inputs' version: they are read from storage, outside React.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  return useMemo(() => readHijriInputs(prefStore), [r]);
}

/** A day's Gregorian, Hijri and Bengali dates under the person's Hijri inputs, the same as Home's and the Ramadan
 *  page's. It remembers the days it worked out until an input changes. */
export function useCalendarDays(): DayResolver {
  const inputs = useHijriInputs();
  return useMemo(() => calendarDays(inputs), [inputs]);
}

/** Whose holidays, national days and week the calendar shows: the country the Hijri date follows (the saved place's,
 *  else the phone's), as on the website. Bangladesh when neither is known. */
export const useCalendarCountry = (): string => useHijriInputs().country ?? DEFAULT_COUNTRY;

/** Maghrib of a civil day at the saved place ("17:18"), when the Hijri date changes; null without a place. */
export function useMaghribOn(ymd: string): string | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  return useMemo(() => {
    if (!place) return null;
    const at = calcPrayerTimesForDay(place.latitude, place.longitude, ymd).maghrib;
    return Number.isNaN(at.getTime()) ? null : formatTime(at);
    // `version` changes when the place's zone has loaded, `rev` with the prayer time settings (the tab stays open
    // behind them).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [place, version, rev, ymd]);
}
