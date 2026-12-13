import { createZikrSettings, meaningLangFor, parseMeaningLang } from '@/features/zikr/settings';
import { PREF_KEYS, type PrefStore } from '@/lib/prefs';

// P5-04: counter settings kept on this phone.

function memoryPrefs(): PrefStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getString: (k) => data.get(k),
    setString: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

describe('zikr settings', () => {
  it('defaults: meanings follow the app, the screen stays on', () => {
    expect(createZikrSettings(memoryPrefs()).get()).toEqual({
      meaningLang: 'app',
      keepAwake: true,
    });
  });

  it('survive a restart (a new store over the same saved prefs)', () => {
    const prefs = memoryPrefs();
    const a = createZikrSettings(prefs);
    a.setMeaningLang('en');
    a.setKeepAwake(false);
    expect(prefs.getString(PREF_KEYS.zikrMeaningLang)).toBe('en');
    expect(createZikrSettings(prefs).get()).toEqual({ meaningLang: 'en', keepAwake: false });
    a.setMeaningLang('app');
    expect(prefs.getString(PREF_KEYS.zikrMeaningLang)).toBeUndefined();
  });

  it('the meaning language: the choice, else the app language, either way round', () => {
    expect(meaningLangFor('app', 'bn')).toBe('bn');
    expect(meaningLangFor('app', 'en')).toBe('en');
    expect(meaningLangFor('en', 'bn')).toBe('en');
    expect(meaningLangFor('bn', 'en')).toBe('bn');
    expect(parseMeaningLang('fr')).toBe('app');
  });
});
