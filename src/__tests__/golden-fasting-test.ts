import {
  fastingFixture,
  replayCertain,
  replayFastingDay,
  replayRamadanWindow,
  replaySpecialDays,
} from '@/features/dev/golden/fasting';

// Core's fasting golden vectors (core 0.12.0, fixtures/fasting.json) replayed under Jest; the same replay runs on
// Hermes in the dev screen (/dev/golden). Tests run in Asia/Dhaka (jest.globalSetup.js), the recorded zone.
describe('Fasting golden vectors (core fixtures/fasting.json)', () => {
  it('runs in the recorded zone', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(fastingFixture.zone);
  });

  it('gives every recorded fasting day: 361 Hijri days (and none) on 7 weekdays', () => {
    const r = replayFastingDay();
    expect(r.checked).toBe(361 * 7);
    expect(r.diffs).toEqual([]);
  });

  it('gives every recorded special day on the same grid', () => {
    const r = replaySpecialDays();
    expect(r.checked).toBe(361 * 7);
    expect(r.diffs).toEqual([]);
  });

  it('gives every recorded Ramadan window: five Hijri settings, every day from 15 Dec 2026 to 15 Apr 2027', () => {
    const r = replayRamadanWindow();
    expect(r.checked).toBe(5 * 122);
    expect(r.diffs).toEqual([]);
  });

  it('gives whether each day is known or forecast, 1 Feb to 15 Mar 2027 in each setting', () => {
    const r = replayCertain();
    expect(r.checked).toBe(5 * 43);
    expect(r.diffs).toEqual([]);
  });

  it('reports a difference when an answer is wrong (the replay is not vacuous)', () => {
    const [m, d, weekday, , ...rest] = fastingFixture.day[0];
    const broken = { ...fastingFixture, day: [[m, d, weekday, 'haram', ...rest]] };
    expect(replayFastingDay(broken as typeof fastingFixture).diffs).toHaveLength(1);
  });
});
