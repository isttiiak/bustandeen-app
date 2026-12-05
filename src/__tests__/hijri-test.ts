import { formatHijri } from '@/features/hijri/logic/format';
import {
  applyServerHijri,
  isHijriManual,
  parseRecords,
  readHijriInputs,
} from '@/features/hijri/logic/inputs';
import {
  RECORDS_STALE_MS,
  refreshMoonSighting,
  resetHijriSyncForTests,
  syncHijriFromServer,
} from '@/features/hijri/store';
import { PREF_KEYS, prefStore, type PrefStore } from '@/lib/prefs';

jest.mock('@/features/hijri/api/moonSighting', () => ({ fetchMoonSighting: jest.fn() }));
const { fetchMoonSighting } = jest.requireMock('@/features/hijri/api/moonSighting') as {
  fetchMoonSighting: jest.Mock;
};

const memory = (init: Record<string, string> = {}): PrefStore => {
  const data = new Map(Object.entries(init));
  return {
    getString: (k) => data.get(k),
    setString: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
};
const RECORD = {
  id: 'r1',
  country: 'BD',
  hijriYear: 1448,
  hijriMonth: 7,
  startDate: '2026-12-11',
  effectiveFrom: '2026-12-10',
  offset: -1,
  note: '',
};

describe('Hijri inputs (web keys and rules, T4.1)', () => {
  it('reads the choice as the website does: 1 manual, 0 Automatic, absent = a non-zero offset was chosen', () => {
    expect(isHijriManual(memory({ [PREF_KEYS.hijriManual]: '1' }))).toBe(true);
    expect(
      isHijriManual(memory({ [PREF_KEYS.hijriManual]: '0', [PREF_KEYS.hijriOffset]: '1' }))
    ).toBe(false);
    expect(isHijriManual(memory({ [PREF_KEYS.hijriOffset]: '-1' }))).toBe(true);
    expect(isHijriManual(memory({ [PREF_KEYS.hijriOffset]: '0' }))).toBe(false);
    expect(isHijriManual(memory())).toBe(false);
  });

  it('clamps the offset to -1, 0, +1 and keeps only well-formed records', () => {
    const store = memory({
      [PREF_KEYS.hijriOffset]: '5',
      [PREF_KEYS.hijriCountry]: 'BD',
      [PREF_KEYS.moonSighting]: JSON.stringify([
        RECORD,
        { ...RECORD, startDate: '11 Dec' },
        { country: 'BD' },
        null,
      ]),
    });
    expect(readHijriInputs(store)).toEqual({
      manual: false,
      userOffset: 0,
      country: 'BD',
      records: [RECORD],
    });
    expect(parseRecords('not json')).toEqual([]);
    expect(parseRecords('{"a":1}')).toEqual([]);
  });

  it("copies the server's offset and choice at sign-in, clamped; ignores a reply without them", () => {
    const store = memory();
    expect(applyServerHijri(store, { hijriOffset: -1, hijriManual: true })).toBe(true);
    expect(store.getString(PREF_KEYS.hijriOffset)).toBe('-1');
    expect(store.getString(PREF_KEYS.hijriManual)).toBe('1');
    expect(applyServerHijri(store, { hijriOffset: -1, hijriManual: true })).toBe(false);
    expect(applyServerHijri(store, { hijriOffset: 3 })).toBe(true);
    expect(store.getString(PREF_KEYS.hijriOffset)).toBe('0');
    expect(store.getString(PREF_KEYS.hijriManual)).toBe('1');
    expect(applyServerHijri(store, { displayName: 'x' })).toBe(false);
    expect(applyServerHijri(store, null)).toBe(false);
  });

  it('writes the server copy to the phone store', () => {
    syncHijriFromServer({ hijriOffset: 1, hijriManual: false });
    expect(prefStore.getString(PREF_KEYS.hijriOffset)).toBe('1');
    expect(prefStore.getString(PREF_KEYS.hijriManual)).toBe('0');
    prefStore.remove(PREF_KEYS.hijriOffset);
    prefStore.remove(PREF_KEYS.hijriManual);
  });
});

describe('moon-sighting records', () => {
  beforeEach(() => {
    resetHijriSyncForTests();
    fetchMoonSighting.mockReset();
    prefStore.remove(PREF_KEYS.moonSighting);
  });

  it('caches the list, looks again only after an hour, and keeps the cache when offline', async () => {
    fetchMoonSighting.mockResolvedValue([RECORD]);
    await refreshMoonSighting();
    expect(JSON.parse(prefStore.getString(PREF_KEYS.moonSighting) ?? '[]')).toEqual([RECORD]);

    await refreshMoonSighting(Date.now() + 5 * 60_000);
    expect(fetchMoonSighting).toHaveBeenCalledTimes(1);

    fetchMoonSighting.mockRejectedValue(new Error('offline'));
    await refreshMoonSighting(Date.now() + RECORDS_STALE_MS + 1);
    expect(fetchMoonSighting).toHaveBeenCalledTimes(2);
    expect(JSON.parse(prefStore.getString(PREF_KEYS.moonSighting) ?? '[]')).toEqual([RECORD]);
  });
});

describe('formatHijri', () => {
  it("writes the website's form in English and Bangla", () => {
    expect(formatHijri({ year: 1448, month: 9, day: 1 }, 'en')).toBe('1 Ramaḍān 1448 AH');
    expect(formatHijri({ year: 1448, month: 7, day: 25 }, 'bn')).toBe('২৫ রজব ১৪৪৮ হিজরি');
  });

  it('gives nothing when the engine had no Islamic calendar', () => {
    expect(formatHijri({ year: 0, month: 0, day: 0 }, 'en')).toBeNull();
  });
});
