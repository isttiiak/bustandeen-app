import {
  calcPrayerTimesForDay,
  fastDate,
  fastingDay,
  readSavedPlace,
  resolveHijriDay,
  type RamadanWindow,
} from '@bustandeen/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { readHijriInputs } from '@/features/hijri/logic/inputs';
import {
  noFastSuggested,
  openDay,
  openRamadan,
  type OpenRamadan,
} from '@/features/hijri/logic/openDay';
import { useHijriRev, useMoonOpen } from '@/features/hijri/store';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { addDays, noonOf } from '@/lib/days';
import { prefStore } from '@/lib/prefs';

import { cautionsToConfirm } from '../logic/dayRules';
import { nextSunnahFast } from '../logic/quick';
import { ramadanBasis, startMayChange, type RamadanBasis } from '../logic/ramadan';

// What kind of fasting day a date is, for the person's own Hijri settings. The date itself is a fast date (core
// `fastDate`): after Maghrib the Hijri date has moved on, but the fast is still that date's (Arafah's is not Eid's).

/** The Hijri date and core's rules of a fast date. `open`: what the end of Ramadan leaves open about it; then the rule is
 *  only a forecast, and a screen says so instead. No sunnah fast is named on a day that may be Eid in the person's country. */
export function useFastDayRule(day: string) {
  const rev = useHijriRev();
  return useMemo(
    () => {
      const inputs = readHijriInputs(prefStore);
      const { hijri } = resolveHijriDay({ ...inputs, day });
      const rule = fastingDay(hijri, noonOf(day).getDay());
      return {
        hijri,
        rule: noFastSuggested(inputs, day) ? { ...rule, recommended: [] } : rule,
        /** Core's own rule: what the day is by the person's date, for the cautions asked before a fast is logged. */
        named: rule,
        open: openDay(inputs, day),
      };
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
        const rule = fastingDay(hijri, noonOf(day).getDay());
        // Never a day that may be Eid, nor one whose caution says to join a day beside it when that may be Eid.
        const skip =
          noFastSuggested(inputs, day) ||
          (cautionsToConfirm(rule, 'voluntary', undefined, undefined).length > 0 &&
            [-1, 1].some((n) => noFastSuggested(inputs, addDays(day, n))));
        return { hijri, rule: skip ? { ...rule, recommended: [] } : rule };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [today, rev]
  );
}

/** The current or next Ramadan for the person's settings, with its possible 30th; not worked out unless it is needed. */
export function useRamadanWindow(today: string, enabled: boolean): OpenRamadan | null {
  const rev = useHijriRev();
  return useMemo(
    () => (enabled ? openRamadan(today, readHijriInputs(prefStore)) : null),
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

/** Whether the start of a Ramadan that nobody announced may still change (`startMayChange`). */
export function useStartMayChange(w: RamadanWindow, today: string): boolean {
  const { namedOf } = useMoonOpen(today);
  return startMayChange(w.days[0]?.date ?? today, today, namedOf(today));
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

/** The fast to look at now: once today's Maghrib has passed its fast is over, and the next one is the one to plan (owner's
 *  phone test, 2026-12-28). Only what is shown moves on: the fast date itself does not change at Maghrib. */
export function shownFastDay(now: Date = new Date()): string {
  const today = fastDate(now);
  const place = readSavedPlace();
  if (!place) return today;
  try {
    const { maghrib } = calcPrayerTimesForDay(place.latitude, place.longitude, today);
    return now >= maghrib ? addDays(today, 1) : today;
  } catch {
    return today;
  }
}

/** The time each minute and the day on screen. On return to the app the page follows the fast date if it was showing
 *  the one that ended (as the Salat tab), never while the person is looking at it. */
export function useFastClock() {
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState(() => shownFastDay());
  const openedOn = useRef(selected);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const at = new Date();
      const today = shownFastDay(at);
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
