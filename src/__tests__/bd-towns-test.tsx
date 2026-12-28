import { loadZoneLookup, resetZoneLookupForTests } from '@bustandeen/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import bdNames from '../../assets/data/bdPlaceNames.json';

import { placeLabel, placeOf, placeShortLabel } from '@/features/place/logic/placeLabel';
import { PLACE_INDEX } from '@/features/place/logic/places';
import {
  nearestPlaceIn,
  normalizeForSearch,
  searchPlacesIn,
} from '@/features/place/logic/placeSearch';
import { PlaceScreen } from '@/features/place/screens/PlaceScreen';
import { clearPlace, getSavedPlace, savePlace } from '@/features/place/store';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { getOneFix } from '@/platform/location';
import { ToastProvider } from '@/ui/Overlays';

// Bangladesh's 64 district towns: the cases of the website's `utils/geocode.test.ts` (v5.238.0), then the app's screen.

jest.mock('@/platform/location', () => ({ getOneFix: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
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
  setLang('en');
  fetchSpy.mockReset();
});

/** The 64 districts as the government's list has them, by division: the list must hold these and no others. */
const DISTRICTS = [
  "Barguna Barishal Bhola Jhalokati Patuakhali Pirojpur Bandarban Brahmanbaria Chandpur Chattogram Cox's_Bazar",
  'Cumilla Feni Khagrachhari Lakshmipur Noakhali Rangamati Dhaka Faridpur Gazipur Gopalganj Kishoreganj Madaripur',
  'Manikganj Munshiganj Narayanganj Narsingdi Rajbari Shariatpur Tangail Bagerhat Chuadanga Jashore Jhenaidah Khulna',
  'Kushtia Magura Meherpur Narail Satkhira Jamalpur Mymensingh Netrokona Sherpur Bogura Chapainawabganj Joypurhat',
  'Naogaon Natore Pabna Rajshahi Sirajganj Dinajpur Gaibandha Kurigram Lalmonirhat Nilphamari Panchagarh Rangpur',
  'Thakurgaon Habiganj Moulvibazar Sunamganj Sylhet',
]
  .join(' ')
  .split(' ')
  .map((n) => n.replace('_', ' '));

const label = (en: string) => `${en}, Bangladesh`;
const nameAt = (lat: number, lon: number, country: string | null = 'BD') =>
  nearestPlaceIn(PLACE_INDEX, lat, lon, country)?.name;
const towns = PLACE_INDEX.filter((r) => r[4]);

describe("Bangladesh's 64 district towns", () => {
  it('are all in the list once, in both scripts', () => {
    expect(DISTRICTS).toHaveLength(64);
    expect(towns.map((r) => r[0]).sort()).toEqual([...DISTRICTS].sort());
    expect(new Set(towns.map((r) => r[4]!.bn)).size).toBe(64);
    const bd = PLACE_INDEX.filter((r) => r[1] === 'BD');
    expect(new Set(bd.map((r) => normalizeForSearch(r[0]))).size).toBe(bd.length);
  });

  it.each(towns.map((r) => [r[0], r] as const))(
    '%s is found by every name, and names itself',
    (en, r) => {
      const { bn, alt = [] } = r[4]!;
      for (const q of [en, bn, bn.normalize('NFD'), ...alt])
        expect(searchPlacesIn(PLACE_INDEX, q)[0]).toMatchObject({
          name: label(en),
          match: 'exact',
        });
      expect(searchPlacesIn(PLACE_INDEX, label(en))[0]?.name).toBe(label(en));
      expect(searchPlacesIn(PLACE_INDEX, `${bn}, বাংলাদেশ`)[0]?.name).toBe(label(en));
      expect(placeLabel(label(en), 'bn')).toBe(`${bn}, বাংলাদেশ`);
      expect(placeLabel(label(en), 'en')).toBe(label(en));
      expect(nameAt(r[2], r[3])).toBe(label(en));
    }
  );

  it.each(['Barishal', 'Bogura', 'Chattogram', 'Cumilla', 'Jashore'])(
    '%s is found by its name from before 2018 too',
    (en) => {
      const old = {
        Barishal: 'Barisal',
        Bogura: 'Bogra',
        Chattogram: 'Chittagong',
        Cumilla: 'Comilla',
        Jashore: 'Jessore',
      }[en]!;
      expect(searchPlacesIn(PLACE_INDEX, old)[0]?.name).toBe(label(en));
    }
  );
});

describe('names around the big cities of Bangladesh', () => {
  it.each([
    ['Motijheel', 23.733, 90.417, 'Dhaka'],
    ['Mirpur 10', 23.807, 90.3687, 'Dhaka'],
    ['the airport', 23.8433, 90.3978, 'Dhaka'],
    ['Uttara', 23.8728, 90.3965, 'Dhaka'],
    ['Keraniganj', 23.7, 90.345, 'Dhaka'],
    ['Tongi', 23.8915, 90.4023, 'Gazipur'],
    ['Fatullah', 23.64, 90.483, 'Narayanganj'],
    ['Narayanganj', 23.6135, 90.503, 'Narayanganj'],
    ['Munshiganj', 23.5517, 90.5346, 'Munshiganj'],
    ['Manikganj', 23.8577, 90.0096, 'Manikganj'],
    ['Patenga', 22.236, 91.797, 'Chattogram'],
    ['Cumilla Cantonment', 23.48, 91.12, 'Cumilla'],
    ['Banglabandha, 9 km from Siliguri', 26.6331, 88.4143, 'Panchagarh'],
  ])('%s', (_where, lat, lon, name) => {
    expect(nameAt(lat, lon)).toBe(label(name));
  });

  it('a place in India keeps the name it had', () => {
    expect(nameAt(26.5167, 88.7333, 'IN')).toBe('Siliguri, India');
    expect(nameAt(22.5726, 88.3639, 'IN')).toBe('Kolkata, India');
  });
});

describe('a similar spelling', () => {
  it.each([
    ['Kurigarm', 'Kurigram'],
    ['Laxmipur', 'Lakshmipur'],
    ['Kishorgonj', 'Kishoreganj'],
    ['Coxbazar', "Cox's Bazar"],
    ['Dahka', 'Dhaka'],
    ['Moymensingh', 'Mymensingh'],
    ['Kurigarm, Bangladesh', 'Kurigram'],
    ['কুড়ীগ্রাম', 'Kurigram'],
    ['মুন্সিগঞ্জ', 'Munshiganj'],
    ['নেত্রকোনা', 'Netrokona'],
    ['রাঙামাটি', 'Rangamati'],
  ])('%s offers %s, and only offers it', (typed, name) => {
    const [first] = searchPlacesIn(PLACE_INDEX, typed, { home: 'BD' });
    expect(first).toMatchObject({ name: label(name), match: 'close' });
  });

  it('is not guessed from very little, or when a name already begins that way', () => {
    expect(searchPlacesIn(PLACE_INDEX, 'qz')).toEqual([]);
    expect(searchPlacesIn(PLACE_INDEX, 'chand').every((p) => p.match !== 'close')).toBe(true);
  });
});

describe('a saved place in Bangla', () => {
  it('has a Bangla name also under every older name, and no other place changes', () => {
    for (const [en, bn] of Object.entries(bdNames))
      expect(placeLabel(label(en), 'bn')).toBe(`${bn}, বাংলাদেশ`);
    expect(placeLabel('Near Mymensingh, Bangladesh', 'bn')).toBe('ময়মনসিংহের কাছে, বাংলাদেশ');
    for (const other of ['London, United Kingdom', 'Nawabganj, India', '23.81, 90.41', ''])
      expect(placeLabel(other, 'bn')).toBe(other);
  });

  it('takes its ending in a sentence', () => {
    const place = { latitude: 25.812, longitude: 89.643, name: 'Kurigram, Bangladesh' };
    expect(placeShortLabel(place, 'Asia/Dhaka', 'bn')).toBe('কুড়িগ্রাম');
    expect(placeShortLabel(place, 'Asia/Dhaka', 'en')).toBe('Kurigram');
    expect(placeOf('কুড়িগ্রাম', 'bn')).toBe('কুড়িগ্রামের');
    expect(placeOf('ঠাকুরগাঁও', 'bn')).toBe('ঠাকুরগাঁওয়ের');
    expect(placeOf('London', 'bn')).toBe('London-এর');
    expect(placeOf('Kurigram', 'en')).toBe('Kurigram');
    expect(placeOf(placeLabel('Kurigram, Bangladesh', 'bn'), 'bn')).toBe('কুড়িগ্রাম, বাংলাদেশের');
  });
});

describe('the place screen', () => {
  const open = () =>
    render(
      <ToastProvider>
        <PlaceScreen />
      </ToastProvider>
    );
  const typed = (text: string) =>
    act(async () => {
      fireEvent.changeText(screen.getByTestId('place-query'), text);
      await new Promise((r) => setTimeout(r, 200)); // the pause before suggestions
    });
  const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));

  it('suggests while typing, from the phone only, and saves the English name', async () => {
    prefStore.setString(PREF_KEYS.placeLookup, 'osm');
    setLang('bn');
    await open();
    await typed('ক');
    expect(screen.queryByTestId('place-suggestion-0')).toBeNull();
    await typed('কুড়ি');
    expect(screen.getByText('কুড়িগ্রাম, বাংলাদেশ')).toBeOnTheScreen();
    expect(fetchSpy).not.toHaveBeenCalled();
    await press('place-suggestion-0');
    expect(JSON.parse(prefStore.getString(PREF_KEYS.location)!)).toEqual({
      latitude: 25.812,
      longitude: 89.643,
      name: 'Kurigram, Bangladesh',
    });
  });

  it('the Search button saves the exact name, but only offers a similar one', async () => {
    await open();
    await typed('Kurigarm');
    await press('place-search');
    expect(screen.getByText('Did you mean:')).toBeOnTheScreen();
    expect(getSavedPlace()).toBeNull();
    await typed('Comilla');
    await press('place-search');
    expect(getSavedPlace()?.name).toBe('Cumilla, Bangladesh');
  });

  it('an answer to an older text does not fill the list', async () => {
    prefStore.setString(PREF_KEYS.placeLookup, 'osm');
    let answer: (v: unknown) => void = () => undefined;
    fetchSpy.mockReturnValue(new Promise((r) => (answer = r)));
    await open();
    await typed('Rajshahi');
    await press('place-search');
    await typed('Feni');
    await act(async () =>
      answer({
        ok: true,
        json: async () => [{ lat: '24.37', lon: '88.6', display_name: 'Rajshahi, Bangladesh' }],
      })
    );
    expect(getSavedPlace()).toBeNull();
    expect(screen.getByText('Feni, Bangladesh')).toBeOnTheScreen();
  });

  it('names a location by its own country, from the real zone map', async () => {
    resetZoneLookupForTests();
    jest.mocked(getOneFix).mockResolvedValue({ kind: 'ok', latitude: 26.5167, longitude: 88.7333 });
    await open();
    await press('place-locate');
    expect(getSavedPlace()?.name).toBe('Siliguri, India');
    await loadZoneLookup();
  });

  it('shows a place saved under an older name in Bangla, and leaves what is saved', async () => {
    savePlace({ latitude: 22.338, longitude: 91.832, name: 'Chittagong, Bangladesh' });
    setLang('bn');
    await open();
    expect(screen.getByText('চট্টগ্রাম, বাংলাদেশ')).toBeOnTheScreen();
    expect(getSavedPlace()?.name).toBe('Chittagong, Bangladesh');
  });
});
