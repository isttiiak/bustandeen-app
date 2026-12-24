import {
  calcPrayerTimesForDay,
  fastDate,
  fastingDay,
  ramadanWindow,
  resolveHijriDay,
  type RamadanWindow,
} from '@bustandeen/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { readHijriInputs } from '@/features/hijri/logic/inputs';
import { useHijriRev } from '@/features/hijri/store';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { noonOf } from '@/lib/days';
import { prefStore } from '@/lib/prefs';

import { nextSunnahFast } from '../logic/quick';
import { ramadanBasis, type RamadanBasis } from '../logic/ramadan';

// What kind of fasting day a date is, for the person's own Hijri settings. The date itself is a fast date (core
// `fastDate`): after Maghrib the Hijri date has moved on, but the fast is still that date's (Arafah's is not Eid's).

/** The Hijri date and core's rules of a fast date. */
export function useFastDayRule(day: string) {
  const rev = useHijriRev();
  return useMemo(
    () => {
      const { hijri } = resolveHijriDay({ ...readHijriInputs(prefStore), day });
      return { hijri, rule: fastingDay(hijri, noonOf(day).getDay()) };
    },
    // `rev` is the Hijri inputs' version: they are read from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [day, rev]
  );
}

/** The next sunnah fast within a week, for the person's Hijri settings. */
export function useNextSunnahFast(today: string) {
  const rev = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      return nextSunnahFast(today, (day) => {
        const { hijri } = resolveHijriDay({ ...inputs, day });
        return { hijri, rule: fastingDay(hijri, noonOf(day).getDay()) };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [today, rev]
  );
}

/** The current or next Ramadan for the person's settings; not worked out unless it is needed. */
export function useRamadanWindow(today: string, enabled: boolean): RamadanWindow | null {
  const rev = useHijriRev();
  return useMemo(
    () => {
      if (!enabled) return null;
      const inputs = readHijriInputs(prefStore);
      return ramadanWindow(today, (day) => resolveHijriDay({ ...inputs, day }).hijri);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [today, enabled, rev]
  );
}

/** What a Ramadan's first day rests on, for the person's settings. */
export function useRamadanBasis(w: RamadanWindow | null): RamadanBasis {
  const rev = useHijriRev();
  const first = w?.days[0]?.date;
  const year = w?.hijriYear;
  return useMemo(
    () =>
      first && year
        ? ramadanBasis(resolveHijriDay({ ...readHijriInputs(prefStore), day: first }), year)
        : { kind: 'ummAlQura' },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [first, year, rev]
  );
}

/** Suhoor's end, Fajr and Maghrib of a fast date at the saved place; null without one or where the sun gives no times.
 *  Worked out on the phone (rule 6). */
export function useFastTimes(day: string): { sehri: Date; fajr: Date; maghrib: Date } | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  return useMemo(() => {
    if (!place) return null;
    try {
      const { sehri, fajr, maghrib } = calcPrayerTimesForDay(place.latitude, place.longitude, day);
      return Number.isNaN(+sehri) || Number.isNaN(+maghrib) ? null : { sehri, fajr, maghrib };
    } catch {
      return null;
    }
    // Signals: the place's zone has loaded, the prayer time settings changed (Home stays open behind them).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [place, day, version, rev]);
}

/** The time each minute and the day on screen. On return to the app the page follows the fast date if it was showing
 *  the one that ended (as the Salat tab), never while the person is looking at it. */
export function useFastClock() {
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState(() => fastDate());
  const openedOn = useRef(selected);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const at = new Date();
      const today = fastDate(at);
      setNow(at);
      const was = openedOn.current;
      if (today === was) return;
      openedOn.current = today;
      setSelected((d) => (d === was ? today : d));
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return { now, selected, setSelected };
}
