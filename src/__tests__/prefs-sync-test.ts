import { forgetAccountPrefs, PREF_KEYS, type PrefSource, type PrefStore } from '@/lib/prefs';
import { createOutbox, type Outbox } from '@/sync/outbox/engine';
import { createOutboxRepo } from '@/sync/outbox/repo';
import { createPrefsSync, SYNCED_KEYS, type PrefsMap } from '@/sync/prefsSync';
import { wipeAccountPrefs } from '@/sync/wipeAccount';

// Settings sync (P2-14 part B, web `utils/prefsSync.ts`): per setting the newer side wins.

jest.mock('@/db/runner', () => ({ openSqlRunner: jest.fn() }));
const helpers = jest.requireActual('../../jest/sqlite');

/** The website's list (`SYNCED_KEYS`, web `4fa15c13`, v5.217.0), without its `bustandeen_` prefix. */
const WEB_KEYS =
  `reduce_motion high_contrast vibration zikr_sound tasbih_mode tasbih_target zikr_audio zikr_volume
  zikr_play_on_tap zikr_hidden share_card_prefs lang discreet_mode salat_calendar_flowers cycle_height_unit
  cycle_weight_unit hide_bmi home_special home_adhkar focus_habits home_timeline home_sections_off home_goals
  zikr_quick zikr_quick_action zikr_fix_days quran_last tasbih_breakdown salat_auto_count show_sunnah_guide
  show_nafl_guide salat_adhkar asr_madhab calc_method place_lookup musafir musafir_history musafir_kaza_rule
  arabic_font qfs_arabic qfs_translation qfs_translit qfs_tafsir quran_translit quran_listen_counts
  quran_autoplay quran_autonext quran_speed quran_view reciter ayah_reciter quran_translations
  quran_translations_manual tafsir_edition calendar_layers calendar_grid calendar_week_start calendar_weekend
  calendar_show theme_mode`
    .split(/\s+/)
    .map((k) => `bustandeen_${k}`);

const { lang: LANG, themeMode: THEME, vibration: VIB, calcMethod: METHOD } = PREF_KEYS;
const NOW = 1_800_000_000_000;

const opened: (() => void)[] = [];
afterEach(() => opened.splice(0).forEach((stop) => stop()));

async function phone(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  let by: PrefSource = 'person';
  let listener: (key: string, by: PrefSource) => void = () => {};
  const store: PrefStore = {
    getString: (k) => data.get(k),
    setString: (k, v) => {
      if (data.get(k) === v) return;
      data.set(k, v);
      listener(k, by);
    },
    remove: (k) => {
      data.delete(k);
      listener(k, by);
    },
  };
  const db = helpers.runner(await helpers.openMigrated());
  const s = {
    data,
    store,
    uid: null as string | null | undefined,
    verified: true,
    online: true,
    front: true,
    now: NOW,
    server: {} as PrefsMap,
    puts: [] as PrefsMap[],
    shown: [] as string[][],
  };
  const account = () => (s.verified ? (s.uid ?? null) : null);
  let ids = 0;
  const makeOutbox = (): Outbox =>
    createOutbox({
      repo: createOutboxRepo(db),
      owner: account,
      newId: () => `op-${++ids}`,
      now: () => s.now,
      request: async (_path, opts) => {
        if (!s.online) throw new Error('offline');
        const { prefs } = opts.body as { prefs: PrefsMap };
        s.puts.push(prefs);
        // The server's merge: newer wins, a time ahead of its clock is cut off.
        for (const [k, e] of Object.entries(prefs)) {
          const t = Math.min(e.t, NOW + 5 * 60_000);
          if (!s.server[k] || s.server[k].t < t) s.server[k] = { v: e.v, t };
        }
      },
    });
  let outbox = makeOutbox();
  const make = () =>
    createPrefsSync({
      store,
      outbox: async () => outbox,
      signedIn: () => s.uid,
      account,
      fetch: async () => {
        if (!s.online) throw new Error('offline');
        return { ...s.server };
      },
      now: () => s.now,
      inFront: () => s.front,
      asApp: (fn) => {
        by = 'app';
        fn();
        by = 'person';
      },
      onChanged: (keys) => s.shown.push([...keys]),
    });
  let sync = make();
  listener = sync.changed;
  opened.push(() => sync.stop());
  const settle = async () => {
    for (let i = 0; i < 10; i += 1) await new Promise((r) => setImmediate(r));
  };
  return Object.assign(s, {
    settle,
    outbox: () => outbox,
    choose: (k: string, v: string) => store.setString(k, v),
    byApp: (k: string, v: string) => {
      by = 'app';
      store.setString(k, v);
      by = 'person';
    },
    async signIn(uid: string) {
      s.uid = uid;
      sync.onAuth();
      await settle();
    },
    async signOut() {
      s.uid = null;
      sync.onAuth();
      await settle();
    },
    async pull() {
      await sync.sync();
      await settle();
    },
    async back() {
      sync.onReturn();
      await settle();
    },
    async push() {
      await sync.queueNow();
      await settle();
    },
    leave() {
      s.front = false;
      sync.onLeave();
    },
    fresh: (uid: string) => sync.fresh(uid),
    /** The app is killed and opened again. */
    restart() {
      sync.stop();
      outbox = makeOutbox();
      outbox.recover();
      sync = make();
      listener = sync.changed;
    },
  });
}

describe('which settings', () => {
  it('are all on the website list', () => {
    expect(SYNCED_KEYS.filter((k) => !WEB_KEYS.includes(k))).toEqual([]);
    expect(new Set(SYNCED_KEYS).size).toBe(34);
  });

  it.each([
    ['the exact place never leaves the phone (rule 6)', PREF_KEYS.location],
    ['OpenStreetMap is agreed to on each phone (D45)', PREF_KEYS.placeLookup],
    ['Night and Sand are this phone’s (D45)', PREF_KEYS.appThemeMode],
    ['the Hijri choice goes with the profile', PREF_KEYS.hijriOffset],
    ['the Hijri choice goes with the profile', PREF_KEYS.hijriManual],
    ['the day start goes with the profile', 'bustandeen_day_start_mode'],
    ['reminders are per phone', PREF_KEYS.notifSuhoor],
    ['reminders are per phone', PREF_KEYS.notifIftar],
  ])('not synced: %s (%s)', (_why, key) => {
    expect(SYNCED_KEYS as readonly string[]).not.toContain(key);
  });

  it('does not store the others the server sends', async () => {
    const p = await phone();
    p.server = {
      bustandeen_cycle_weight_unit: { v: 'kg', t: 5 },
      bustandeen_musafir_history: { v: '[]', t: 5 },
      [PREF_KEYS.placeLookup]: { v: 'osm', t: 5 },
    };
    await p.signIn('a');
    expect([...p.data.keys()].sort()).toEqual(
      [PREF_KEYS.prefsTs, PREF_KEYS.prefsUid, PREF_KEYS.musafir].sort()
    );
  });
});

describe('merging', () => {
  it('a guest’s settings give way to the account’s; what the account lacks is sent as old', async () => {
    const p = await phone();
    p.choose(LANG, 'bn');
    p.choose(VIB, '0');
    p.server = { [LANG]: { v: 'en', t: 50 } };
    await p.signIn('a');
    expect(p.data.get(LANG)).toBe('en');
    expect(p.shown).toEqual([[LANG, PREF_KEYS.musafir]]);
    expect(p.puts).toEqual([{ [VIB]: { v: '0', t: 1 } }]);
  });

  it('newer here is sent, newer there is taken', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'en', t: 50 }, [THEME]: { v: 'dark', t: 50 } };
    await p.signIn('a');
    p.choose(LANG, 'bn');
    p.server[THEME] = { v: 'light', t: NOW + 10 };
    await p.pull();
    expect(p.server[LANG]).toEqual({ v: 'bn', t: NOW });
    expect(p.data.get(THEME)).toBe('light');
    // Nothing more to say.
    p.puts.length = 0;
    await p.pull();
    expect(p.puts).toEqual([]);
  });

  it('a change is sent after a moment, several as one', async () => {
    const p = await phone();
    await p.signIn('a');
    p.choose(LANG, 'bn');
    p.choose(VIB, '0');
    expect(p.puts).toEqual([]);
    await p.push();
    expect(p.puts).toEqual([{ [LANG]: { v: 'bn', t: NOW }, [VIB]: { v: '0', t: NOW } }]);
  });

  it('a default the app writes is not a choice', async () => {
    const p = await phone();
    p.server = { [METHOD]: { v: 'Karachi', t: 50 } };
    await p.signIn('a');
    p.byApp(METHOD, 'MuslimWorldLeague');
    await p.push();
    expect(p.puts).toEqual([]);
    p.restart();
    const q = await phone();
    q.byApp(METHOD, 'MuslimWorldLeague');
    q.server = { [METHOD]: { v: 'Karachi', t: 50 } };
    await q.signIn('a');
    expect(q.data.get(METHOD)).toBe('Karachi');
  });

  it('a value a newer website wrote is kept as it is and not written back', async () => {
    const p = await phone();
    p.server = { [THEME]: { v: 'aurora', t: 50 } };
    await p.signIn('a');
    await p.pull();
    expect(p.puts).toEqual([]);
    expect(p.server[THEME]).toEqual({ v: 'aurora', t: 50 });
  });

  it('a change made while the server was answering wins', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'en', t: 50 } };
    p.uid = 'a';
    const run = p.pull();
    p.choose(LANG, 'bn');
    await run;
    expect(p.data.get(LANG)).toBe('bn');
  });
});

describe('a phone clock that is wrong', () => {
  it('behind: the change still counts as later than what it replaced', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'en', t: NOW } };
    p.now = NOW - 86_400_000;
    await p.signIn('a');
    p.choose(LANG, 'bn');
    await p.push();
    await p.pull();
    expect(p.data.get(LANG)).toBe('bn');
    expect(p.server[LANG]!.v).toBe('bn');
  });

  it('ahead: the server’s time is taken, so later changes elsewhere still arrive', async () => {
    const p = await phone();
    p.now = NOW + 30 * 86_400_000;
    await p.signIn('a');
    p.choose(LANG, 'bn');
    await p.push();
    await p.pull();
    p.server[LANG] = { v: 'en', t: NOW + 10 * 60_000 };
    await p.pull();
    expect(p.data.get(LANG)).toBe('en');
  });
});

describe('offline and app kill', () => {
  it('a change made offline goes out after the app was killed', async () => {
    const p = await phone();
    await p.signIn('a');
    p.online = false;
    p.choose(LANG, 'bn');
    await p.push();
    p.choose(VIB, '0');
    await p.push();
    // One waiting write, with both.
    expect(p.outbox().unsent('a', 'prefs')).toBe(1);
    p.restart();
    p.online = true;
    p.now += 60_000;
    await p.outbox().flush();
    expect(p.server).toMatchObject({ [LANG]: { v: 'bn' }, [VIB]: { v: '0' } });
  });

  it('killed before it was even queued: the next sync sends it', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'en', t: 50 } };
    await p.signIn('a');
    p.choose(LANG, 'bn');
    p.restart();
    await p.pull();
    expect(p.server[LANG]).toEqual({ v: 'bn', t: NOW });
  });

  it('kept while the server has not confirmed the sign-in', async () => {
    const p = await phone();
    p.verified = false;
    await p.signIn('a');
    p.choose(LANG, 'bn');
    await p.push();
    expect(p.puts).toEqual([]);
    p.verified = true;
    p.server = { [LANG]: { v: 'en', t: 50 } };
    await p.signIn('a');
    await p.outbox().flush();
    expect(p.data.get(LANG)).toBe('bn');
    expect(p.server[LANG]!.v).toBe('bn');
  });
});

describe('return to the app', () => {
  it('a read that depends on a setting waits for one changed meanwhile', async () => {
    const p = await phone();
    await p.signIn('a');
    expect(await p.fresh('a')).toBe(true);
    // Left and back within the 30 seconds, and the school chosen on the website in between.
    p.leave();
    p.server = { [METHOD]: { v: 'Karachi', t: 50 } };
    p.now += 5_000;
    p.front = true;
    expect(await p.fresh('a')).toBe(true);
    expect(p.data.get(METHOD)).toBe('Karachi');
    // On screen for long: asked again.
    p.server = { [METHOD]: { v: 'Egyptian', t: 60 } };
    p.now += 50_000;
    await p.fresh('a');
    expect(p.data.get(METHOD)).toBe('Karachi');
    p.now += 10_000;
    await p.fresh('a');
    expect(p.data.get(METHOD)).toBe('Egyptian');
  });

  it('a read made in the background does not count for the return', async () => {
    const p = await phone();
    await p.signIn('a');
    p.leave();
    expect(await p.fresh('a')).toBe(false);
    await p.pull(); // another sync in the background
    p.server = { [METHOD]: { v: 'Karachi', t: 50 } };
    p.front = true;
    p.now += 5_000;
    expect(await p.fresh('a')).toBe(true);
    expect(p.data.get(METHOD)).toBe('Karachi');
  });

  it('at a cold start it waits until the server has confirmed the sign-in', async () => {
    const p = await phone();
    p.verified = false;
    p.server = { [METHOD]: { v: 'Karachi', t: 50 } };
    await p.signIn('a');
    const asked = p.fresh('a');
    expect(p.data.get(METHOD)).toBeUndefined();
    p.verified = true;
    await p.signIn('a');
    expect(await asked).toBe(true);
    expect(p.data.get(METHOD)).toBe('Karachi');
    // Signed out while it waited: no.
    p.verified = false;
    const again = p.fresh('a');
    await p.signOut();
    expect(await again).toBe(false);
  });

  it('they are not called fresh when that failed, or for another account', async () => {
    const p = await phone();
    p.online = false;
    await p.signIn('a');
    expect(await p.fresh('a')).toBe(false);
    p.online = true;
    expect(await p.fresh('b')).toBe(false);
    expect(await p.fresh('a')).toBe(true);
    p.leave();
    p.front = true;
    p.online = false;
    expect(await p.fresh('a')).toBe(false);
  });

  it('asks again at most every 30 seconds', async () => {
    const p = await phone();
    await p.signIn('a');
    p.server = { [LANG]: { v: 'bn', t: 50 } };
    p.now += 29_000;
    await p.back();
    expect(p.data.get(LANG)).toBeUndefined();
    p.now += 1000;
    await p.back();
    expect(p.data.get(LANG)).toBe('bn');
  });
});

describe('two accounts on one phone', () => {
  it('the second starts from its own settings, and gets nothing of the first', async () => {
    const p = await phone({ [PREF_KEYS.appThemeMode]: 'night', [PREF_KEYS.placeLookup]: 'osm' });
    await p.signIn('a');
    p.choose(LANG, 'bn');
    await p.push();
    await p.signOut();
    expect(p.data.get(LANG)).toBe('bn');
    p.server = { [VIB]: { v: '0', t: 50 } };
    p.puts.length = 0;
    await p.signIn('b');
    expect(p.data.get(LANG)).toBeUndefined();
    expect(p.data.get(VIB)).toBe('0');
    expect(p.puts).toEqual([]);
    expect(p.shown).toContainEqual([LANG]);
    // This phone's own choices stay.
    expect(p.data.get(PREF_KEYS.appThemeMode)).toBe('night');
    expect(p.data.get(PREF_KEYS.placeLookup)).toBe('osm');
  });

  it('a change waiting for the first is not sent as the second', async () => {
    const p = await phone();
    await p.signIn('a');
    p.choose(LANG, 'bn');
    await p.signIn('b');
    await p.push();
    expect(p.puts).toEqual([]);
  });

  it('back in the same account, a guest’s change in between gives way', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'en', t: 50 } };
    await p.signIn('a');
    await p.signOut();
    p.choose(LANG, 'bn');
    await p.signIn('a');
    expect(p.data.get(LANG)).toBe('en');
  });

  it('signing out while the server answers changes nothing here', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'bn', t: 50 } };
    p.uid = 'a';
    const run = p.pull();
    p.uid = null;
    await run;
    expect(p.data.get(LANG)).toBeUndefined();
  });

  it('the first account’s answer arriving after the second signed in is dropped', async () => {
    const p = await phone();
    p.server = { [LANG]: { v: 'bn', t: 50 } };
    p.uid = 'a';
    const run = p.pull();
    p.server = {};
    await p.signIn('b');
    await run;
    expect(p.data.get(LANG)).toBeUndefined();
    expect(p.puts).toEqual([]);
  });

  it('a journey is kept without where and how long, leaves at sign-out, and is never sent', async () => {
    const M = PREF_KEYS.musafir;
    const saved = () => JSON.parse(p.data.get(M) ?? 'null') as unknown;
    const p = await phone();
    // None yet: said as such, so it differs from settings that were not read.
    await p.signIn('a');
    expect(saved()).toEqual({ active: false });
    const trip = { active: true, startedAt: '2026-12-13', startAfter: 'asr', school: 'hanafi' };
    p.server = {
      [M]: { v: JSON.stringify({ ...trip, destination: 'Chattogram', plannedStay: 4 }), t: 50 },
    };
    await p.pull();
    expect(saved()).toEqual(trip);
    p.server[M] = { v: JSON.stringify({ active: false }), t: 60 };
    await p.pull();
    expect(saved()).toEqual({ active: false });
    await p.signOut();
    expect(p.data.get(M)).toBeUndefined();
    await p.signIn('a');
    expect(saved()).toEqual({ active: false });
    p.server[M] = { v: 'not json', t: 70 };
    await p.pull();
    expect(saved()).toEqual({ active: false });
    await p.push();
    expect(p.puts).toEqual([]);
  });

  it('discreet mode leaves at sign-out, comes back at sign-in, and is sent when she changes it here', async () => {
    const D = PREF_KEYS.discreetMode;
    const p = await phone();
    p.server = { [D]: { v: '1', t: 50 } };
    await p.signIn('a');
    expect(p.data.get(D)).toBe('1');
    await p.signOut();
    expect(p.data.get(D)).toBeUndefined();
    await p.signIn('a');
    expect(p.data.get(D)).toBe('1');
    expect(p.puts).toEqual([]);
    p.choose(D, '0');
    await p.push();
    expect(p.server[D]?.v).toBe('0');
  });

  it('her choice about the likely fertile days leaves the phone with her', async () => {
    const F = PREF_KEYS.fertileDays;
    const p = await phone();
    await p.signIn('a');
    p.byApp(F, '1');
    await p.signOut();
    expect(p.data.get(F)).toBeUndefined();
    await p.signIn('b');
    expect(p.data.get(F)).toBeUndefined();
  });

  it('discreet mode chosen offline is on again at the next sign-in, before it was ever sent', async () => {
    const D = PREF_KEYS.discreetMode;
    const p = await phone();
    p.server = { [D]: { v: '0', t: 50 } };
    await p.signIn('a');
    p.online = false;
    p.choose(D, '1');
    await p.push();
    await p.signOut();
    expect(p.data.get(D)).toBeUndefined();
    p.online = true;
    await p.signIn('a');
    expect(p.data.get(D)).toBe('1');
  });

  it('a discreet mode that cannot be read is not overwritten by an older choice of this phone', async () => {
    const D = PREF_KEYS.discreetMode;
    const p = await phone();
    p.server = { [D]: { v: '0', t: 50 } };
    await p.signIn('a');
    p.server = { [D]: { v: '1', t: 0 } };
    await p.pull();
    expect(p.puts).toEqual([]);
  });

  it('the last place read goes to the account, leaves with it, comes back at sign-in, and never reaches another', async () => {
    const LAST = PREF_KEYS.quranLast;
    const at = (surah: number, ayah: number) => JSON.stringify({ surah, ayah });
    const p = await phone();
    // A guest's place is not sent.
    p.choose(LAST, at(36, 5));
    expect(p.puts).toEqual([]);
    await p.signIn('a');
    p.choose(LAST, at(2, 255));
    p.choose(PREF_KEYS.quranPos, '{"2":255}');
    await p.push();
    expect(p.server[LAST]?.v).toBe(at(2, 255));
    expect(Object.keys(p.server)).not.toContain(PREF_KEYS.quranPos);
    // Sign-out, as the query cache does it.
    forgetAccountPrefs('a', p.store);
    await p.signOut();
    expect(p.data.get(LAST)).toBeUndefined();
    expect(p.data.get(PREF_KEYS.quranPos)).toBeUndefined();
    await p.signIn('a');
    expect(p.data.get(LAST)).toBe(at(2, 255));
    forgetAccountPrefs('a', p.store);
    await p.signOut();
    p.server = {};
    p.puts.length = 0;
    await p.signIn('b');
    expect(p.data.get(LAST)).toBeUndefined();
    expect(p.puts).toEqual([]);
  });

  it('after an account is deleted, the next one gets nothing of it', async () => {
    const p = await phone();
    await p.signIn('a');
    p.choose(LANG, 'bn');
    p.byApp(PREF_KEYS.discreetMode, '1');
    wipeAccountPrefs('a', p.store);
    await p.signOut();
    expect([...p.data.values()].join()).not.toContain('a,');
    expect(p.data.get(PREF_KEYS.prefsUid)).toBe('deleted');
    expect(p.data.get(PREF_KEYS.prefsTs)).toBeUndefined();
    expect(p.data.get(PREF_KEYS.discreetMode)).toBeUndefined();
    p.puts.length = 0;
    p.server = {};
    await p.signIn('b');
    expect(p.puts).toEqual([]);
  });
});
