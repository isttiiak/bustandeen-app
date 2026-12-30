import { countryAt, deviceCountry, loadZoneLookup } from '@bustandeen/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { getOneFix } from '@/platform/location';

import { osmReverse, osmSearch } from '../api/osm';
import {
  coordinatesLabel,
  looksLikeRawCoordinates,
  PLACE_INDEX,
  type StoredPlace,
} from '../logic/places';
import {
  nearestPlaceIn,
  normalizeForSearch,
  searchPlacesIn,
  type PlaceMatch,
} from '../logic/placeSearch';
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
  // The country comes from the zone map, also on the phone.
  await loadZoneLookup();
  return nearestPlaceIn(PLACE_INDEX, lat, lon, countryAt(lat, lon))?.name ?? null;
}

const SUGGEST_AFTER_MS = 150;

/** Cities for a typed name from the phone's own list, places of the phone's country first. */
const onPhone = (query: string) => searchPlacesIn(PLACE_INDEX, query, { home: deviceCountry() });

/**
 * The website's LocationPicker flow (`components/LocationPicker.tsx`): "Use my location" (one fix, the
 * permission asked only on that tap), or a city search: cities are suggested from the second letter, always from the
 * phone's own list, so typing sends nothing. The Search button saves a sure answer at once and offers the rest; a
 * similar spelling is only offered.
 */
export function usePlacePicker(onSaved?: (place: StoredPlace) => void) {
  const { t } = useTranslation();
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceMatch[]>([]);
  const [lookup, setLookupState] = useState<PlaceLookup>(getPlaceLookup);
  /** Only the answer to the latest text may fill the list; -1 once the screen is gone. */
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current = -1;
    },
    []
  );

  const save = useCallback(
    (place: StoredPlace) => {
      savePlace(place);
      setSuggestions([]);
      onSaved?.(place);
    },
    [onSaved]
  );

  /** How it was found is not saved; the name is always the English one. */
  const pick = useCallback(
    ({ latitude, longitude, name }: PlaceMatch) => {
      latest.current++;
      Keyboard.dismiss();
      save({ latitude, longitude, name });
    },
    [save]
  );

  const chooseLookup = useCallback((mode: PlaceLookup) => {
    latest.current++;
    setSearching(false);
    setLookupState(mode);
    setPlaceLookup(mode);
    setSuggestions([]);
    setSearchError('');
  }, []);

  /** The person went on without the fix they asked for: when it comes, it is dropped. */
  const locateTurn = useRef(0);
  const stopLocating = useCallback(() => {
    locateTurn.current++;
    setLocating(false);
  }, []);

  /** One fix, named and saved. Resolves true when a place was saved, null when it was stopped. */
  const locate = useCallback(async (): Promise<boolean | null> => {
    const turn = ++locateTurn.current;
    setLocating(true);
    setLocError('');
    const fix = await getOneFix();
    if (locateTurn.current !== turn) return null;
    if (fix.kind !== 'ok') {
      setLocError(fix.kind === 'denied' ? t('place.gpsDenied') : t('place.gpsFailed'));
      setLocating(false);
      return false;
    }
    const city = await nameFor(fix.latitude, fix.longitude, lookup);
    if (locateTurn.current !== turn) return null;
    save({
      latitude: fix.latitude,
      longitude: fix.longitude,
      name: city ?? coordinatesLabel(fix.latitude, fix.longitude),
    });
    setLocating(false);
    return true;
  }, [lookup, save, t]);

  const type = useCallback((text: string) => {
    const turn = ++latest.current;
    setQuery(text);
    setSearching(false);
    setSearchError('');
    // After a pause: a letter must not wait for the search of the one before.
    setTimeout(() => {
      if (latest.current === turn)
        setSuggestions(normalizeForSearch(text).length < 2 ? [] : onPhone(text));
    }, SUGGEST_AFTER_MS);
  }, []);

  const search = useCallback(async () => {
    if (!query.trim()) return;
    const turn = ++latest.current;
    setSearching(true);
    setSearchError('');
    setSuggestions([]);
    try {
      const results: PlaceMatch[] =
        lookup === 'osm'
          ? (await osmSearch(query)).map((r) => ({ ...r, match: 'part' }))
          : onPhone(query);
      if (latest.current !== turn) return;
      const exact = results.filter((r) => r.match === 'exact');
      const sure = exact.length === 1 ? exact[0] : results.length === 1 ? results[0] : undefined;
      if (!results.length) {
        setSearchError(
          lookup === 'device' ? t('prayerTimes.cityNotFoundDevice') : t('prayerTimes.cityNotFound')
        );
      } else if (sure && sure.match !== 'close') pick(sure);
      else setSuggestions(results);
    } catch {
      if (latest.current !== turn) return;
      setSearchError(t('prayerTimes.searchFailed'));
    }
    setSearching(false);
  }, [lookup, query, pick, t]);

  return {
    locating,
    locError,
    query,
    type,
    searching,
    searchError,
    suggestions,
    lookup,
    chooseLookup,
    locate,
    stopLocating,
    search,
    pick,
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
