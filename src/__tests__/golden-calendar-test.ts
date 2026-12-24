import {
  calendarFixture,
  replayBengali,
  replayDays,
  replayEvents,
  replayMonths,
} from '@/features/dev/golden/calendar';

// Core's calendar golden vectors (core 0.14.0, fixtures/calendar.json) replayed under Jest; the same replay runs on
// Hermes in the dev screen (/dev/golden).
describe('Calendar golden vectors (core fixtures/calendar.json)', () => {
  it('gives every recorded Bengali date and year of month lengths', () => {
    const r = replayBengali();
    expect(r.checked).toBe(862 + 18);
    expect(r.diffs).toEqual([]);
  });

  it('gives every recorded day in five Hijri settings', () => {
    const r = replayDays();
    expect(r.checked).toBe(5 * 212);
    expect(r.diffs).toEqual([]);
  });

  it('gives every recorded month and the grid helpers', () => {
    const r = replayMonths();
    const { cases, months } = calendarFixture;
    const rows = cases.reduce((n, c) => n + c.hijriMonths.length, 0);
    expect(rows).toBeGreaterThan(5 * 24);
    expect(r.checked).toBe(rows + months.greg.length + months.bn.length + 7 + 7 + 4);
    expect(r.diffs).toEqual([]);
  });

  it('gives every recorded event, and none on the other days', () => {
    const r = replayEvents();
    expect(r.checked).toBe(2 * (8 * 730 + 23));
    expect(r.diffs).toEqual([]);
  });

  it('reports a difference when an answer is wrong (the replay is not vacuous)', () => {
    const [ymd, y, m, d] = calendarFixture.bengali[0]!;
    const broken = { ...calendarFixture, bengali: [[ymd, y, m, d + 1]], bengaliLengths: [] };
    expect(replayBengali(broken as unknown as typeof calendarFixture).diffs).toHaveLength(1);
  });
});
