import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadZoneLookup, placeZone, readSavedPlace } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { roundForOsm } from '@/features/place/api/osm';
import {
  coordinatesLabel,
  countryLabel,
  looksLikeRawCoordinates,
  parseStoredPlace,
  PLACE_INDEX,
} from '@/features/place/logic/places';
import { nearestPlaceIn, searchPlacesIn, type PlaceRow } from '@/features/place/logic/placeSearch';
import { PlaceScreen } from '@/features/place/screens/PlaceScreen';
import { clearPlace, getSavedPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { ToastProvider } from '@/ui/Overlays';
import { getOneFix } from '@/platform/location';

// P3-01: the saved place, as the website keeps it (`bustandeen_location`), named on the phone.

jest.mock('@/platform/location', () => ({ getOneFix: jest.fn() }));
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn(), push: jest.fn() }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const fetchSpy = jest.fn();
beforeAll(() => {
  global.fetch = fetchSpy as unknown as typeof fetch;
});
beforeEach(() => {
  clearPlace();
  prefStore.remove(PREF_KEYS.placeLookup);
  fetchSpy.mockReset();
  mockBack.mockReset();
  jest.mocked(getOneFix).mockReset();
});

describe('the city index', () => {
  it.each([
    // sha256 of frontend/src/data/<name>.generated.json at web 64b58642 (v5.238.0).
    ['placeIndex', '168bb12793ea23f5de0eebe4bc333798598b18340b72459c749c930c7de6b67f'],
    ['bdPlaceNames', '036b26ce27abdc7276abf1e38111c2b399d792729b757b501f99e399100214ed'],
  ])("%s is the website's file, byte for byte (D32)", (name, hash) => {
    const bytes = readFileSync(join(__dirname, '..', '..', 'assets', 'data', `${name}.json`));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
  });

  it("names every country as the website's browser does (Intl.DisplayNames, missing on Hermes)", () => {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    for (const code of new Set(PLACE_INDEX.map((r) => r[1]))) {
      expect(countryLabel(code)).toBe(dn.of(code));
    }
  });
});

describe('naming a place on the phone (web geocode.ts rules)', () => {
  it('finds a city by name, accents and commas ignored, largest first', () => {
    const r = searchPlacesIn(PLACE_INDEX, 'dhaka');
    expect(r[0]?.name.startsWith('Dhaka')).toBe(true);
    expect(searchPlacesIn(PLACE_INDEX, 'Chíttagong')[0]?.name.startsWith('Chattogram')).toBe(true);
    expect(searchPlacesIn(PLACE_INDEX, 'sylhet, bangladesh')[0]?.name.startsWith('Sylhet')).toBe(
      true
    );
    expect(searchPlacesIn(PLACE_INDEX, '   ')).toEqual([]);
    expect(searchPlacesIn(PLACE_INDEX, 'a').length).toBe(5);
  });

  it('names a fix by the largest city in the metro, "Near" further out, nothing past 200 km', () => {
    expect(nearestPlaceIn(PLACE_INDEX, 23.78, 90.4, 'BD')?.name.startsWith('Dhaka')).toBe(true);
    const mid = nearestPlaceIn(PLACE_INDEX, 0, -30, null); // the middle of the Atlantic
    expect(mid).toBeNull();
    const rows: PlaceRow[] = [['Town', 'BD', 24, 90]];
    expect(nearestPlaceIn(rows, 24.6, 90, 'BD')?.name.startsWith('Near Town')).toBe(true);
  });

  it('falls back to coordinates and recognises them later', () => {
    expect(coordinatesLabel(23.8103, 90.4125)).toBe('23.81, 90.41');
    expect(looksLikeRawCoordinates('23.81, 90.41')).toBe(true);
    expect(looksLikeRawCoordinates('Dhaka, Bangladesh')).toBe(false);
  });

  it('rounds coordinates to about 1 km before OpenStreetMap', () => {
    expect(roundForOsm(23.81034)).toBe(23.81);
    expect(roundForOsm(-0.12781)).toBe(-0.13);
  });
});

describe('the saved place', () => {
  it("is stored in the website's exact shape and read back by core", async () => {
    savePlace({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' });
    expect(JSON.parse(prefStore.getString('bustandeen_location')!)).toEqual({
      latitude: 23.8103,
      longitude: 90.4125,
      name: 'Dhaka, Bangladesh',
    });
    expect(readSavedPlace()).toEqual({
      latitude: 23.8103,
      longitude: 90.4125,
      name: 'Dhaka, Bangladesh',
    });
    expect(getSavedPlace()?.name).toBe('Dhaka, Bangladesh');
    // The zone map (tz-lookup, D30) loads on the phone after a save.
    await loadZoneLookup();
    expect(placeZone(23.8103, 90.4125)).toBe('Asia/Dhaka');
    clearPlace();
    expect(readSavedPlace()).toBeNull();
  });

  it('reads a place the website saved, and refuses what core refuses', () => {
    expect(parseStoredPlace('{"latitude":51.5,"longitude":-0.12,"name":"London"}')?.name).toBe(
      'London'
    );
    expect(parseStoredPlace('{"latitude":51.5,"longitude":-0.12}')?.name).toBe('');
    expect(parseStoredPlace('{"latitude":"51.5","longitude":-0.12}')).toBeNull();
    expect(parseStoredPlace('not json')).toBeNull();
    expect(parseStoredPlace(null)).toBeNull();
  });
});

describe('place screen', () => {
  const renderScreen = () =>
    render(
      <ToastProvider>
        <PlaceScreen />
      </ToastProvider>
    );

  beforeEach(() => setLang('en'));

  it('asks no permission until "Use my location" is tapped', async () => {
    await renderScreen();
    expect(screen.getByText('Set your location to see prayer times')).toBeOnTheScreen();
    expect(getOneFix).not.toHaveBeenCalled();
  });

  it('saves the fix with the nearest city name, on the phone only', async () => {
    jest.mocked(getOneFix).mockResolvedValue({ kind: 'ok', latitude: 23.79, longitude: 90.41 });
    await renderScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-locate')));
    expect(getSavedPlace()).toMatchObject({ latitude: 23.79, longitude: 90.41 });
    expect(getSavedPlace()?.name.startsWith('Dhaka')).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled(); // on-device names: no network at all
    expect(mockBack).toHaveBeenCalled();
  });

  // With approximate location only (D31) Android never starts GPS: the place needs the network location (owner's phone test).
  it('no place found: says what to turn on, and that the city can be typed', async () => {
    jest.mocked(getOneFix).mockResolvedValue({ kind: 'failed' });
    await renderScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-locate')));
    expect(
      screen.getByText(/Turn on Location Accuracy, Wi-Fi and internet .* Or type your city below\./)
    ).toBeOnTheScreen();
    expect(getSavedPlace()).toBeNull();
  });

  it('permission refused: says so, and the city search still saves a place', async () => {
    jest.mocked(getOneFix).mockResolvedValue({ kind: 'denied' });
    await renderScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-locate')));
    expect(screen.getByText('Location not allowed. Type your city below.')).toBeOnTheScreen();
    expect(getSavedPlace()).toBeNull();

    await act(async () => fireEvent.changeText(screen.getByTestId('place-query'), 'Karachi'));
    await act(async () => fireEvent.press(screen.getByTestId('place-search')));
    expect(getSavedPlace()?.name.startsWith('Karachi')).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('offers a list when several cities match, and says when none does', async () => {
    await renderScreen();
    await act(async () => fireEvent.changeText(screen.getByTestId('place-query'), 'san'));
    await act(async () => fireEvent.press(screen.getByTestId('place-search')));
    expect(screen.getByText('Pick your city:')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-suggestion-0')));
    expect(getSavedPlace()).not.toBeNull();

    clearPlace();
    await act(async () => fireEvent.changeText(screen.getByTestId('place-query'), 'zzzzqq'));
    await act(async () => fireEvent.press(screen.getByTestId('place-search')));
    expect(screen.getByText(/Not in the on-device city list/)).toBeOnTheScreen();
  });

  it('says the location goes to OpenStreetMap, rounded, only when OpenStreetMap is chosen', async () => {
    await renderScreen();
    expect(screen.getByText(/The location stays on this phone/)).toBeOnTheScreen();
    expect(screen.queryByText(/sent to OpenStreetMap\. It is kept/)).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('place-lookup-osm')));
    expect(screen.getByText(/rounded to about 1 km is sent to OpenStreetMap/)).toBeOnTheScreen();
    expect(screen.queryByText(/The location stays on this phone/)).toBeNull();
  });

  it('OpenStreetMap, when chosen: sends the typed city only, to Nominatim', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '24.37', lon: '88.6', display_name: 'Rajshahi, Bangladesh, x' }],
    });
    await renderScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-lookup-osm')));
    expect(prefStore.getString(PREF_KEYS.placeLookup)).toBe('osm');
    await act(async () => fireEvent.changeText(screen.getByTestId('place-query'), 'Rajshahi'));
    await act(async () => fireEvent.press(screen.getByTestId('place-search')));
    const url = String(fetchSpy.mock.calls[0]?.[0]);
    expect(url.startsWith('https://nominatim.openstreetmap.org/search?q=Rajshahi&')).toBe(true);
    // The saved name is always the English one, whatever language the place or the phone speaks.
    expect(url).toContain('accept-language=en');
    expect(getSavedPlace()).toEqual({
      latitude: 24.37,
      longitude: 88.6,
      name: 'Rajshahi, Bangladesh',
    });
  });

  it('names a place saved as bare coordinates when the screen opens (web self-heal)', async () => {
    savePlace({ latitude: 23.79, longitude: 90.41, name: '23.79, 90.41' });
    await renderScreen();
    await act(async () => {});
    expect(getSavedPlace()?.name.startsWith('Dhaka')).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('OpenStreetMap names a fix from the rounded location only', async () => {
    jest
      .mocked(getOneFix)
      .mockResolvedValue({ kind: 'ok', latitude: 23.81034, longitude: 90.41251 });
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({ address: { city: 'Dhaka', country: 'Bangladesh' } }),
    });
    prefStore.setString(PREF_KEYS.placeLookup, 'osm');
    await renderScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-locate')));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toBe(
      'https://nominatim.openstreetmap.org/reverse?lat=23.81&lon=90.41&format=json&zoom=10&accept-language=en'
    );
    expect(Object.keys(init.headers).sort()).toEqual(['Accept', 'User-Agent']);
    // The saved place keeps the fix itself, on the phone only, as on the website.
    expect(getSavedPlace()).toEqual({
      latitude: 23.81034,
      longitude: 90.41251,
      name: 'Dhaka, Bangladesh',
    });
  });

  it('clears the saved place', async () => {
    savePlace({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka, Bangladesh' });
    await renderScreen();
    await act(async () => fireEvent.press(screen.getByTestId('place-clear')));
    expect(readSavedPlace()).toBeNull();
  });
});

describe('app start (web main.tsx, TIME-03 P1-05)', () => {
  const fresh = () => {
    let start: () => void = () => {};
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module: start runs once per load
      start = require('@/features/place/store').startPrayerPlace;
    });
    return start;
  };
  beforeEach(() => {
    for (const k of [
      'bustandeen_prayer_defaults_v1',
      'bustandeen_calc_method',
      'bustandeen_asr_madhab',
      'bustandeen_prayer_defaults_suggest',
    ])
      prefStore.remove(k);
  });

  it('a new person (no place): nothing is pinned, the country default applies', () => {
    fresh()();
    expect(prefStore.getString('bustandeen_calc_method')).toBeUndefined();
    expect(prefStore.getString('bustandeen_prayer_defaults_v1')).toBe('1');
  });

  it('a place already saved but no method chosen: the old default is kept as a choice', () => {
    prefStore.setString(
      'bustandeen_location',
      JSON.stringify({ latitude: 23.8103, longitude: 90.4125, name: 'Dhaka' })
    );
    fresh()();
    expect(prefStore.getString('bustandeen_calc_method')).toBeDefined();
    expect(prefStore.getString('bustandeen_asr_madhab')).toBeDefined();
  });
});
