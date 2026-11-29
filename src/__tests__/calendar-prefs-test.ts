import {
  moveLayer,
  readCalendarPrefs,
  toggleLayer,
  writeCalendarPrefs,
} from '@/features/events/logic/calendarPrefs';
import { createCalendarStore } from '@/features/events/store';
import type { PrefStore } from '@/lib/prefs';

// The cases of the website's calendarPrefs.test.ts, and the approved Bengali default.

const memory = (data: Record<string, string> = {}): PrefStore & { data: typeof data } => ({
  data,
  getString: (k) => data[k],
  setString: (k, v) => void (data[k] = v),
  remove: (k) => void delete data[k],
});

describe('defaults', () => {
  it('English grid, every kind of day, the week of the country', () => {
    expect(readCalendarPrefs({}, 'GB', 'en')).toMatchObject({
      layers: ['greg', 'hijri'],
      grid: 'greg',
      weekStart: 1,
      weekend: [0, 6],
      show: { islamic: true, holiday: true, national: true },
    });
    expect(readCalendarPrefs({}, 'BD', 'en')).toMatchObject({ weekStart: 6, weekend: [5, 6] });
  });

  it('Bengali in Bangladesh or in Bangla only until the user chooses', () => {
    expect(readCalendarPrefs({}, 'BD', 'en').layers).toContain('bn');
    expect(readCalendarPrefs({}, 'GB', 'bn').layers).toContain('bn');
    const chosen = { calendarLayers: 'greg,hijri' };
    expect(readCalendarPrefs(chosen, 'BD', 'bn').layers).toEqual(['greg', 'hijri']);
  });
});

describe('stored settings', () => {
  it('round trip, with the website values', () => {
    const raw = writeCalendarPrefs({
      layers: ['hijri', 'greg', 'bn'],
      grid: 'hijri',
      weekStart: 0,
      weekend: [6, 0],
      show: { islamic: true, holiday: false, national: true },
    });
    expect(raw).toEqual({
      calendarLayers: 'hijri,greg,bn',
      calendarGrid: 'hijri',
      calendarWeekStart: '0',
      calendarWeekend: '0,6',
      calendarShow: 'islamic,national',
    });
    expect(readCalendarPrefs(raw, 'BD', 'en')).toEqual({
      layers: ['hijri', 'greg', 'bn'],
      gridKinds: ['hijri', 'greg'],
      grid: 'hijri',
      weekStart: 0,
      weekend: [0, 6],
      show: { islamic: true, holiday: false, national: true },
    });
  });

  it('no weekend and nothing shown are valid choices', () => {
    const raw = writeCalendarPrefs({
      weekend: [],
      show: { islamic: false, holiday: false, national: false },
    });
    const p = readCalendarPrefs(raw, 'BD', 'en');
    expect(p.weekend).toEqual([]);
    expect(p.show).toEqual({ islamic: false, holiday: false, national: false });
  });

  it('bad values fall back', () => {
    const p = readCalendarPrefs(
      {
        calendarLayers: 'moon',
        calendarGrid: 'bn',
        calendarWeekStart: '9',
        calendarWeekend: 'x',
      },
      'BD',
      'en'
    );
    expect(p).toMatchObject({ grid: 'greg', weekStart: 6, weekend: [5, 6] });
    expect(p.layers).toEqual(['greg', 'hijri', 'bn']);
    expect(readCalendarPrefs({ calendarLayers: 'moon,bn,bn' }, null, 'en').layers).toEqual(['bn']);
  });

  it('the grid is a calendar that is on; Bengali alone gives an English grid', () => {
    const hidden = { calendarLayers: 'hijri', calendarGrid: 'greg' };
    expect(readCalendarPrefs(hidden, null, 'en').grid).toBe('hijri');
    expect(readCalendarPrefs({ calendarLayers: 'bn' }, null, 'en')).toMatchObject({
      grid: 'greg',
      gridKinds: [],
    });
  });
});

describe('changing the calendars', () => {
  it('adds at the end and never removes the last one', () => {
    expect(toggleLayer(['hijri'], 'greg')).toEqual(['hijri', 'greg']);
    expect(toggleLayer(['hijri', 'greg'], 'hijri')).toEqual(['greg']);
    expect(toggleLayer(['greg'], 'greg')).toEqual(['greg']);
  });
  it('moves one place and stops at the ends', () => {
    expect(moveLayer(['greg', 'hijri', 'bn'], 'bn', -1)).toEqual(['greg', 'bn', 'hijri']);
    expect(moveLayer(['greg', 'hijri'], 'greg', -1)).toEqual(['greg', 'hijri']);
    expect(moveLayer(['greg', 'hijri'], 'hijri', 1)).toEqual(['greg', 'hijri']);
  });
});

it('keeps settings across a restart, under the web keys, touching only what changed', () => {
  const phone = memory();
  createCalendarStore(phone).update({ layers: ['hijri', 'greg'], weekStart: 1 });
  expect(phone.data).toEqual({
    bustandeen_calendar_layers: 'hijri,greg',
    bustandeen_calendar_week_start: '1',
  });
  expect(createCalendarStore(phone).get()).toEqual({
    calendarLayers: 'hijri,greg',
    calendarWeekStart: '1',
  });
});
