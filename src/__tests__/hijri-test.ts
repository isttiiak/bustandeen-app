import { formatHijri } from '@/features/hijri/logic/format';
import {
  applyServerHijri,
  isHijriManual,
  parseRecords,
  readHijriInputs,
} from '@/features/hijri/logic/inputs';
import {
  RECORDS_STALE_MS,
  OPEN_STALE_MS,
  refreshMoonSighting,
  resetHijriSyncForTests,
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

  it('reads a two-day offset as the choice, either way (core 0.13.0, D42)', () => {
    for (const n of [-2, 2]) {
      const store = memory({ [PREF_KEYS.hijriOffset]: String(n), [PREF_KEYS.hijriManual]: '1' });
      expect(readHijriInputs(store)).toMatchObject({ manual: true, userOffset: n });
      const fromServer = memory();
      expect(applyServerHijri(fromServer, { hijriOffset: n, hijriManual: true })).toBe(true);
      expect(readHijriInputs(fromServer)).toMatchObject({ manual: true, userOffset: n });
    }
  });

  it('reads an offset outside -2 to +2 as 0 and keeps only well-formed records', () => {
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

  // The server copy through the store, with the outbox: hijri-setting-test.tsx.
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

describe('while the end of Ramadan is not known', () => {
  afterEach(() => {
    prefStore.remove(PREF_KEYS.moonSighting);
    prefStore.remove(PREF_KEYS.hijriCountry);
  });
  it('looks for the announcement again after five minutes', async () => {
    resetHijriSyncForTests();
    fetchMoonSighting.mockReset();
    prefStore.setString(PREF_KEYS.hijriCountry, 'BD');
    fetchMoonSighting.mockResolvedValue([
      { country: 'BD', hijriYear: 1448, hijriMonth: 9, startDate: '2027-02-09' },
    ]);
    const clock = jest.spyOn(Date, 'now');
    // No place in this file, so the Islamic day is the phone's date.
    const noon = new Date(2027, 2, 10, 12).getTime();
    clock.mockReturnValue(noon);
    await refreshMoonSighting(noon);
    await refreshMoonSighting(noon + OPEN_STALE_MS - 1);
    expect(fetchMoonSighting).toHaveBeenCalledTimes(1);
    await refreshMoonSighting(noon + OPEN_STALE_MS);
    expect(fetchMoonSighting).toHaveBeenCalledTimes(2);
    clock.mockRestore();
    resetHijriSyncForTests();
  });
});

describe('formatHijri', () => {
  it('names both dates of a possible 30th of Ramadan', () => {
    const eid = { year: 1448, month: 10, day: 1 };
    expect(formatHijri(eid, 'en', 'thirtieth')).toBe('30 Ramaḍān or 1 Shawwāl 1448 AH');
    expect(formatHijri(eid, 'bn', 'thirtieth')).toMatch(/^৩০ .+ অথবা ১ .+ ১৪৪৮ হিজরি$/);
    expect(formatHijri({ ...eid, day: 2 }, 'en', 'maybeEid')).toBe('1 or 2 Shawwāl 1448 AH');
    expect(formatHijri({ ...eid, day: 2 }, 'bn', 'maybeEid')).toMatch(/^১ অথবা ২ /);
  });

  it("writes the website's form in English and Bangla", () => {
    expect(formatHijri({ year: 1448, month: 9, day: 1 }, 'en')).toBe('1 Ramaḍān 1448 AH');
    expect(formatHijri({ year: 1448, month: 7, day: 25 }, 'bn')).toBe('২৫ রজব ১৪৪৮ হিজরি');
  });

  it('gives nothing when the engine had no Islamic calendar', () => {
    expect(formatHijri({ year: 0, month: 0, day: 0 }, 'en')).toBeNull();
  });
});

describe("the Salat hero's Hijri date (P4-13, web getHijriDate)", () => {
  const { hijriOfDay } = jest.requireActual<typeof import('@/features/hijri/logic/inputs')>(
    '@/features/hijri/logic/inputs'
  );
  const mem = (init: Record<string, string>): PrefStore => {
    const d = { ...init };
    return {
      getString: (k) => d[k],
      setString: (k, v) => {
        d[k] = v;
      },
      remove: (k) => {
        delete d[k];
      },
    };
  };

  it("follows the person's own offset, not plain Umm al-Qura", () => {
    const plain = hijriOfDay('2026-12-11', mem({}));
    const minus = hijriOfDay(
      '2026-12-11',
      mem({ [PREF_KEYS.hijriOffset]: '-1', [PREF_KEYS.hijriManual]: '1' })
    );
    const plainDay = plain.day;
    expect(minus.day === plainDay - 1 || (plainDay === 1 && minus.day >= 29)).toBe(true);
  });
});
