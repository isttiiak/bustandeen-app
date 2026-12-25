import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ASK_EVERY_MS,
  createUpdateCheck,
  HOLD_EVERY_MS,
  RETRY_MS,
} from '@/features/update/logic/check';
import { checkedBuild, hasNewer, isTooOld, parseConfig } from '@/features/update/logic/config';
import { PREF_KEYS } from '@/lib/prefs';

// P2-15: what the server's answer means for this build, when it is asked, and that nobody is locked out by accident.

const answer = (android: Record<string, unknown> = {}) => ({
  ok: true,
  android: {
    minBuild: 1,
    latestBuild: 20,
    latestVersion: '1.2.0',
    maintenance: false,
    message: { en: '', bn: '' },
    storeUrl: 'https://play.google.com/store/apps/details?id=com.bustandeen.app',
    ...android,
  },
});

describe('reading the answer', () => {
  const at = (raw: unknown, build: number) => {
    const c = parseConfig(raw);
    return c ? [isTooOld(c, build), hasNewer(c, build), c.maintenance] : null;
  };

  it.each<[string, unknown, number, [boolean, boolean, boolean] | null]>([
    ['the contract example', answer({ latestBuild: 1 }), 1, [false, false, false]],
    ['below the minimum', answer({ minBuild: 10 }), 9, [true, true, false]],
    ['exactly the minimum', answer({ minBuild: 10 }), 10, [false, true, false]],
    ['exactly the newest', answer({ minBuild: 10 }), 20, [false, false, false]],
    ['newer than the store', answer({ minBuild: 10 }), 21, [false, false, false]],
    ['build unknown', answer({ minBuild: 10 }), 0, [false, false, false]],
    [
      'numbers sent as text',
      answer({ minBuild: '10', latestBuild: '20' }),
      1,
      [false, false, false],
    ],
    ['odd numbers', answer({ minBuild: 9.5, latestBuild: -1 }), 1, [false, false, false]],
    ['maintenance as text', answer({ maintenance: 'true' }), 20, [false, false, false]],
    ['maintenance', answer({ maintenance: true }), 20, [false, false, true]],
    // Nobody could update to a build that is not there.
    ['a minimum above the newest', answer({ minBuild: 30 }), 1, [false, true, false]],
    ['a minimum without a newest', { android: { minBuild: 30 } }, 1, [false, false, false]],
    ['empty android', { android: {} }, 1, [false, false, false]],
    ['no android', { ok: true }, 1, null],
    ['android is text', { android: 'x' }, 1, null],
    ['no body', undefined, 1, null],
    ['a list', [], 1, null],
  ])('%s', (_name, raw, build, want) => expect(at(raw, build)).toEqual(want));

  it('takes only short plain words', () => {
    const c = parseConfig(
      answer({ latestVersion: '<b>2</b>', message: { en: ` ${'a'.repeat(900)}`, bn: 5 } })
    )!;
    expect(c.latestVersion).toBe('');
    expect(c.message).toEqual({ en: 'a'.repeat(300), bn: '' });
    expect(parseConfig(answer({ message: null }))!.message).toEqual({ en: '', bn: '' });
  });

  it('a development build is never asked to update, unless a build is given to try it', () => {
    expect(checkedBuild(true, 7, undefined)).toBe(0);
    expect(checkedBuild(true, 7, 'x')).toBe(0);
    expect(checkedBuild(true, 7, '3')).toBe(3);
    expect(checkedBuild(false, 7, '3')).toBe(7);
  });
});

describe('asking', () => {
  const data = new Map<string, string>();
  const store = {
    getString: (k: string) => data.get(k),
    setString: (k: string, v: string) => void data.set(k, v),
    remove: (k: string) => void data.delete(k),
  };
  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  let reply: () => Promise<unknown>;
  let build = 5;
  let holds: boolean[] = [];
  const fetch = jest.fn(() => reply());
  const start = () =>
    createUpdateCheck({
      store,
      fetch,
      build: () => build,
      now: () => Date.now(),
      hold: (on) => void holds.push(on),
    });
  const later = async (ms: number) => {
    jest.advanceTimersByTime(ms);
    await settle();
  };
  const offline = () => Promise.reject(new Error('offline'));

  beforeEach(() => {
    jest.useFakeTimers({ now: Date.UTC(2027, 0, 1) });
    data.clear();
    build = 5;
    holds = [];
    fetch.mockClear();
    reply = async () => answer();
  });
  afterEach(() => jest.useRealTimers());

  const NOTHING = { needed: false, newer: null, maintenance: null };

  it('no answer, an error or a broken answer: nothing is shown and nothing is held', async () => {
    for (const r of [offline, async () => 'x', async () => ({ android: { minBuild: 'all' } })]) {
      reply = r;
      const c = start();
      c.onOpen();
      expect(c.get()).toEqual(NOTHING);
      await settle();
      expect(c.get()).toEqual(NOTHING);
      expect(holds.at(-1)).toBe(false);
      c.onLeave();
    }
  });

  it('too old: blocks and holds the writes, but never on a later start without a connection', async () => {
    reply = async () => answer({ minBuild: 10 });
    const c = start();
    c.onOpen();
    await settle();
    expect(c.get()).toEqual({ needed: true, newer: null, maintenance: null });
    expect(holds).toEqual([true]);
    // Losing the connection now does not open an app that was told to stop in this run.
    reply = offline;
    c.onLeave();
    c.onOpen();
    await settle();
    expect(c.get().needed).toBe(true);
    c.onLeave();

    holds = [];
    const next = start();
    next.onOpen();
    expect(next.get()).toEqual({ ...NOTHING, newer: { version: '1.2.0' } });
    expect(holds).toEqual([true]); // nothing leaves before the server could be asked
    await settle();
    expect(next.get().needed).toBe(false);
    expect(holds).toEqual([true, false]);
    next.onLeave();
  });

  it('a lowered minimum opens the app on the next return, or within five minutes', async () => {
    reply = async () => answer({ minBuild: 10 });
    const c = start();
    c.onOpen();
    await settle();
    reply = async () => answer({ minBuild: 5 });
    c.onLeave();
    c.onOpen();
    await settle();
    expect(c.get().needed).toBe(false);
    expect(holds.at(-1)).toBe(false);

    reply = async () => answer({ maintenance: true, message: { en: 'Until 2 AM', bn: '' } });
    await later(ASK_EVERY_MS);
    c.onOpen();
    await settle();
    expect(c.get().maintenance).toEqual({ message: { en: 'Until 2 AM', bn: '' } });
    expect(holds.at(-1)).toBe(true);
    reply = async () => answer();
    await later(HOLD_EVERY_MS);
    expect(c.get().maintenance).toBeNull();
    expect(holds.at(-1)).toBe(false);
    c.onLeave();
  });

  it('is asked at most hourly, sooner only after a try without an answer', async () => {
    const c = start();
    const back = async () => {
      c.onLeave();
      c.onOpen();
      await settle();
    };
    await back();
    await later(ASK_EVERY_MS - 1);
    await back();
    expect(fetch).toHaveBeenCalledTimes(1);
    await later(1);
    reply = offline;
    await back();
    await back();
    expect(fetch).toHaveBeenCalledTimes(2);
    await later(RETRY_MS);
    reply = async () => answer();
    await back();
    expect(fetch).toHaveBeenCalledTimes(3);
    // The phone's clock was set back: asked, not silent until it catches up.
    jest.setSystemTime(Date.UTC(2026, 0, 1));
    await back();
    expect(fetch).toHaveBeenCalledTimes(4);
    c.onLeave();
    await later(24 * ASK_EVERY_MS);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('the hint stays closed for that build and comes back for the next one', async () => {
    const c = start();
    c.onOpen();
    await settle();
    expect(c.get().newer).toEqual({ version: '1.2.0' });
    c.closeHint();
    expect(c.get().newer).toBeNull();
    c.onLeave();
    reply = async () => answer({ latestBuild: 21, latestVersion: '1.3.0' });
    const next = start();
    next.onOpen();
    expect(next.get().newer).toBeNull();
    await settle();
    expect(next.get().newer).toEqual({ version: '1.3.0' });
    build = 21;
    const updated = start();
    updated.onOpen();
    await settle();
    expect(updated.get().newer).toBeNull();
    [next, updated].forEach((x) => x.onLeave());
  });

  it('a damaged kept answer is ignored', () => {
    data.set(PREF_KEYS.appConfig, '{"android"');
    const c = start();
    c.onOpen();
    expect(c.get()).toEqual(NOTHING);
    c.onLeave();
  });
});

describe('the build number', () => {
  const read = (native: unknown) => {
    let info!: typeof import('@/platform/appInfo');
    jest.isolateModules(() => {
      jest.doMock('expo', () => ({ requireOptionalNativeModule: () => native }));
      jest.doMock('expo-constants', () => ({ expoConfig: { version: '1.2.0' } }));
      info = jest.requireActual('@/platform/appInfo');
    });
    return info;
  };

  it('comes from the installed app, and is 0 when it cannot be read', () => {
    expect(read({ nativeBuildVersion: '42' }).buildNumber()).toBe(42);
    expect(read({ nativeBuildVersion: '42' }).clientName()).toMatch(/\/1\.2\.0 \(42\)$/);
    expect(read({ nativeBuildVersion: null }).buildNumber()).toBe(0);
    expect(read({ nativeBuildVersion: '1.0' }).buildNumber()).toBe(1);
    expect(read({ nativeBuildVersion: 'x' }).buildNumber()).toBe(0);
    expect(read(null).buildNumber()).toBe(0);
  });

  // Without this module the number would silently be 0 and nobody could ever be asked to update.
  it('the module that knows it is still part of expo-notifications', () => {
    const file = (p: string) => readFileSync(join(process.cwd(), 'node_modules', p), 'utf8');
    const deps = JSON.parse(file('expo-notifications/package.json')).dependencies;
    expect(deps).toHaveProperty('expo-application');
    const kotlin = file(
      'expo-application/android/src/main/java/expo/modules/application/ApplicationModule.kt'
    );
    expect(kotlin).toContain('ExpoApplication');
    expect(kotlin).toContain('nativeBuildVersion');
  });
});
