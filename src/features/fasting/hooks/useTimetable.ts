import {
  calcPrayerTimesForDay,
  countryTimeAdjustments,
  getCalcMethod,
  timetableCountryAt,
} from '@bustandeen/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { readHijriInputs, readUnsettledEid } from '@/features/hijri/logic/inputs';
import { mayBeEid, type OpenRamadan } from '@/features/hijri/logic/openDay';
import { useHijriRev } from '@/features/hijri/store';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import type { StoredPlace } from '@/features/place/logic/places';
import { methodName } from '@/features/prayer-times/logic/methodName';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { prefStore } from '@/lib/prefs';

import type { FastTimes } from '../logic/ramadan';
import { timetableRows, type TimetableRow } from '../logic/timetable';

/** Core's times of a date, null where the sun gives none. */
function timesAt(place: StoredPlace, date: string): FastTimes | null {
  try {
    const { sehri, maghrib } = calcPrayerTimesForDay(place.latitude, place.longitude, date);
    return Number.isNaN(+sehri) || Number.isNaN(+maghrib) ? null : { sehri, maghrib };
  } catch {
    return null;
  }
}

/** The rows of some of the month's days at the saved place, worked out on the phone (rule 6); null without one. */
export function useTimetable(
  days: OpenRamadan['days'],
  possible30: string | null,
  today: string
): TimetableRow[] | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  const hijri = useHijriRev();
  return useMemo(
    () => {
      if (!place) return null;
      const inputs = readHijriInputs(prefStore);
      const unsettled = readUnsettledEid(prefStore);
      return timetableRows(
        { days, possible30 },
        today,
        (date) => timesAt(place, date),
        (date) => mayBeEid(inputs, date) || unsettled(date)
      );
    },
    // Signals: the place's zone has loaded, the prayer time settings or the Hijri date's inputs changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read by core from storage, outside React
    [place, days, possible30, today, version, rev, hijri]
  );
}

/** The name of the calculation method in use: the person's own, or the usual one of the saved place's country. */
export function useMethodName(): string {
  const { t } = useTranslation();
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  return useMemo(
    () => methodName(t, getCalcMethod()),
    // Named, so the React Compiler does not keep the first answer: core reads the method from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [place, version, rev, t]
  );
}

/** The minutes core keeps a Bangladeshi timetable on the safe side: before Fajr, and after sunset. Null for a place or a
 *  method they do not apply to. Only Bangladesh, and within 500 m of its border on both sides, as in core's times:
 *  elsewhere the times are matched to a timetable in other ways. */
export function useSafetyMinutes(): { suhoor: number; iftar: number } | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  return useMemo(
    () => {
      const country = place && timetableCountryAt(place.latitude, place.longitude);
      if (country !== 'BD') return null;
      const { sehri = 0, maghrib = 0 } = countryTimeAdjustments(country, getCalcMethod()) ?? {};
      return sehri < 0 && maghrib > 0 ? { suhoor: -sehri, iftar: maghrib } : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [place, version, rev]
  );
}
