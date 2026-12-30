import { dismissZoneMismatch, formatTime, placeZone, zoneMismatch } from '@bustandeen/core';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { placeLabel, placeShortLabel } from '@/features/place/logic/placeLabel';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { useLang } from '@/features/settings/langStore';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';

import { buildHomeDay, type HomeDay } from './schedule';

/** The current time, refreshed every `ms` (a ticking countdown). */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** The second clock of a tab, which stays mounted behind the others: it stands still while its page is not open, and is right
 *  again at once on return. */
export function useFocusedNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      const id = setInterval(() => setNow(new Date()), 1000);
      return () => clearInterval(id);
    }, [])
  );
  return now;
}

/**
 * Home's day at the saved place, from core; null with no place (Home then shows the "Set Location" card).
 * Worked out again each minute, when the place changes, and when the zone map has loaded; the countdowns in
 * between are plain differences from the second clock.
 */
export function useHomeDay(now: Date): HomeDay | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  const minute = Math.floor(now.getTime() / 60000);
  return useMemo(() => {
    if (!place) return null;
    try {
      return buildHomeDay(place.latitude, place.longitude, new Date(minute * 60000));
    } catch {
      // A place where the sun does not set or rise (polar days): no times, as the website shows none.
      return null;
    }
    // `minute` stands in for `now` (once a minute is enough for the day); `version` makes it read core again
    // once the zone map has loaded and `rev` after the method or ʿAṣr school changed, both kept outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` is the zone map's signal, see above
  }, [place, minute, version, rev]);
}

/** "Dhaka" or "ঢাকা" for the saved place, for the chip under the date; null with no place. */
export function usePlaceLabel(): string | null {
  const lang = useLang();
  const place = useSavedPlace();
  usePlaceVersion();
  if (!place) return null;
  return (
    placeShortLabel(place, placeZone(place.latitude, place.longitude), lang) ||
    placeLabel(place.name, lang)
  );
}

/** The website's zone-mismatch card: the saved place's zone when the phone is on another one and this pair
 *  was not kept; `keep` remembers the pair (core's dismissZoneMismatch). */
export function useZoneMismatch(now: Date) {
  const lang = useLang();
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const [kept, setKept] = useState(0);
  const minute = Math.floor(now.getTime() / 60000);
  const mismatch = useMemo(
    () => (place ? zoneMismatch(new Date(minute * 60000)) : null),
    // `kept` and `version` re-read the dismissal and the zone map
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the minute stands in for `now`
    [place, minute, version, kept]
  );
  const keep = useCallback(() => {
    if (mismatch) dismissZoneMismatch(mismatch.key);
    setKept((k) => k + 1);
  }, [mismatch]);
  if (!mismatch || !place) return null;
  return {
    place: placeShortLabel(place, mismatch.zone, lang) || placeLabel(place.name, lang),
    time: formatTime(now),
    keep,
  };
}
