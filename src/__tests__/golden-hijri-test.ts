import {
  hijriFixture,
  replayCountry,
  replayResolve,
  replayToday,
} from '@/features/dev/golden/hijri';
import { withSavedPlace } from '@/features/dev/golden/place';
import { appCoreEnv } from '@/platform/coreEnv';

// Core's Hijri golden vectors replayed under Jest (the same replay runs on Hermes in the dev screen, /dev/golden).
// Tests run in Asia/Dhaka (jest.globalSetup.js), the recorded zone, so every case runs here.
describe('Hijri golden vectors (core fixtures/hijri.json)', () => {
  it('runs in the recorded zone', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(hijriFixture.zone);
  });

  it('gives every recorded day in every case', () => {
    const r = replayResolve();
    expect(r.checked).toBe(16 * 181);
    expect(r.diffs).toEqual([]);
  });

  it('gives the recorded country for every profile country', () => {
    const r = replayCountry();
    expect(r.checked).toBe(hijriFixture.country.length);
    expect(r.skipped).toBeNull();
    expect(r.diffs).toEqual([]);
  });

  it('gives the Hijri date of the Islamic day at every recorded moment, and leaves the saved place as it was', async () => {
    const before = JSON.stringify({ latitude: 51.5074, longitude: -0.1278 });
    appCoreEnv.kv.setItem('bustandeen_location', before);
    const r = await replayToday(withSavedPlace);
    expect(r.checked).toBe(3 * 144);
    expect(r.diffs).toEqual([]);
    expect(appCoreEnv.kv.getItem('bustandeen_location')).toBe(before);
  });

  it('reports a difference when an answer is wrong (the replay is not vacuous)', () => {
    const [first] = hijriFixture.resolve;
    const [day, y, m, d, ...rest] = first.days[0];
    const broken = {
      ...hijriFixture,
      resolve: [{ ...first, days: [[day, y, m, d + 1, ...rest]] }],
    };
    expect(replayResolve(broken as typeof hijriFixture).diffs).toHaveLength(1);
  });
});
