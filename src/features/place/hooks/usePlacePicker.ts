import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getOneFix } from '@/platform/location';

import { osmReverse, osmSearch } from '../api/osm';
import {
  coordinatesLabel,
  looksLikeRawCoordinates,
  nearestPlaceIn,
  PLACE_INDEX,
  searchPlacesIn,
  type StoredPlace,
} from '../logic/places';
import {
  getPlaceLookup,
  savePlace,
  setPlaceLookup,
  useSavedPlace,
  type PlaceLookup,
} from '../store';

/** "City, Country" for a fix, by the person's choice of place names; null falls back to coordinates. */
async function nameFor(lat: number, lon: number, lookup: PlaceLookup): Promise<string | null> {
  if (lookup === 'osm') return osmReverse(lat, lon);
  return nearestPlaceIn(PLACE_INDEX, lat, lon)?.name ?? null;
}

/**
 * The website's LocationPicker flow (`components/LocationPicker.tsx`): "Use my location" (one fix, the
 * permission asked only on that tap), or a city search; one result is saved at once, more are offered.
 */
export function usePlacePicker(onSaved?: (place: StoredPlace) => void) {
  const { t } = useTranslation();
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [suggestions, setSuggestions] = useState<StoredPlace[]>([]);
  const [lookup, setLookupState] = useState<PlaceLookup>(getPlaceLookup);

  const save = useCallback(
    (place: StoredPlace) => {
      savePlace(place);
      setSuggestions([]);
      onSaved?.(place);
    },
    [onSaved]
  );

  const chooseLookup = useCallback((mode: PlaceLookup) => {
    setLookupState(mode);
    setPlaceLookup(mode);
    setSuggestions([]);
    setSearchError('');
  }, []);

  /** One fix, named and saved. Resolves true when a place was saved. */
  const locate = useCallback(async (): Promise<boolean> => {
    setLocating(true);
    setLocError('');
    const fix = await getOneFix();
    if (fix.kind !== 'ok') {
      setLocError(fix.kind === 'denied' ? t('place.gpsDenied') : t('place.gpsFailed'));
      setLocating(false);
      return false;
    }
    const city = await nameFor(fix.latitude, fix.longitude, lookup);
    save({
      latitude: fix.latitude,
      longitude: fix.longitude,
      name: city ?? coordinatesLabel(fix.latitude, fix.longitude),
    });
    setLocating(false);
    return true;
  }, [lookup, save, t]);

  const search = useCallback(async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchError('');
    setSuggestions([]);
    try {
      const results =
        lookup === 'osm' ? await osmSearch(query) : searchPlacesIn(PLACE_INDEX, query);
      if (!results.length) {
        setSearchError(
          lookup === 'device' ? t('prayerTimes.cityNotFoundDevice') : t('prayerTimes.cityNotFound')
        );
      } else if (results.length === 1) {
        save(results[0]);
      } else {
        setSuggestions(results);
      }
    } catch {
      setSearchError(t('prayerTimes.searchFailed'));
    }
    setSearching(false);
  }, [lookup, query, save, t]);

  return {
    locating,
    locError,
    query,
    setQuery,
    searching,
    searchError,
    suggestions,
    lookup,
    chooseLookup,
    locate,
    search,
    pick: save,
  };
}

/**
 * The website's self-heal (`pages/PrayerTimes.tsx`): a place saved while no name was found shows raw
 * coordinates; try once more per visit, with the person's choice of place names.
 */
export function useRenameRawPlace(): void {
  const place = useSavedPlace();
  const raw = place && looksLikeRawCoordinates(place.name) ? place : null;
  useEffect(() => {
    if (!raw) return;
    let cancelled = false;
    void nameFor(raw.latitude, raw.longitude, getPlaceLookup()).then((city) => {
      if (city && !cancelled) savePlace({ ...raw, name: city });
    });
    return () => {
      cancelled = true;
    };
    // Only when the coordinates change, as on the website.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `raw` is a new object on each save
  }, [raw?.latitude, raw?.longitude]);
}
