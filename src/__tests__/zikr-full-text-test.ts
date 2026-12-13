import { createHash } from 'node:crypto';

import {
  DEFAULT_MEANINGS,
  FULL_PREDEFINED,
  PREDEFINED_TYPES,
  ZIKR_LIBRARY,
  findLibraryItem,
  hasFullerText,
  wasCut,
  zikrDisplay,
  zikrFullText,
} from '@/features/zikr/content';
import bn from '@/locales/bn/common.json';
import en from '@/locales/en/common.json';

// P5-03: a long zikr shows its start in the arch and the whole text in a sheet.

const tFor = (dict: unknown) => (key: string) => {
  const v = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], dict);
  if (typeof v !== 'string') throw new Error(`missing ${key}`);
  return v;
};
const T = { en: tFor(en), bn: tFor(bn) } as const;
const LANGS = ['en', 'bn'] as const;
const ALL = [...PREDEFINED_TYPES, ...ZIKR_LIBRARY.flatMap((c) => c.items.map((i) => i.name))];

describe('which zikr get "Read in full"', () => {
  it('zikr with a fuller form get it; the rest only when their card is cut (on the screen)', () => {
    for (const name of ['SubhanAllah', 'Alhamdulillah', 'Allahu Akbar', 'Astaghfirullah']) {
      expect(hasFullerText(name)).toBe(false);
    }
    for (const name of ['Ayatul Kursi', 'Durud Ibrahim', 'Sayyidul-Istighfar']) {
      expect(hasFullerText(name)).toBe(true);
    }
  });

  it('a card is cut when it needs more lines, or draws fewer characters than it has', () => {
    const text = 'Glory be to Allah and praise Him';
    expect(wasCut(text, [{ text: 'Glory be to Allah ' }, { text: 'and praise Him' }], 2)).toBe(
      false
    );
    // iOS: all lines, more than allowed.
    expect(
      wasCut(text, [{ text: 'Glory ' }, { text: 'be to ' }, { text: 'Allah and praise Him' }], 2)
    ).toBe(true);
    // Android: only the lines drawn, the last one ending at the ellipsis.
    expect(wasCut(text, [{ text: 'Glory be to Allah ' }, { text: 'and pra…' }], 2)).toBe(true);
  });

  it.each(LANGS)(
    'every zikr has a full text that holds at least what the card shows (%s)',
    (lang) => {
      for (const name of ALL) {
        const shown = zikrDisplay(name, lang, T[lang])!;
        const full = zikrFullText(name, lang, T[lang])!;
        expect({
          name,
          arabic: full.arabic.length >= shown.arabic.replace(/…$/, '').length,
        }).toEqual({
          name,
          arabic: true,
        });
      }
    }
  );
});

describe('the full text', () => {
  it('is the library item, word for word, in the language', () => {
    const item = findLibraryItem('Sayyidul-Istighfar')!;
    expect(zikrFullText(item.name, 'en', T.en)).toEqual({
      arabic: item.arabic,
      transliteration: item.transliteration,
      meaning: item.meaning,
    });
    expect(zikrFullText(item.name, 'bn', T.bn)!.meaning).toBe(item.meaningBn);
    // A built-in the library also holds opens the library's full form (web ZikrReferencePanel).
    expect(zikrFullText('Durud Ibrahim', 'en', T.en)!.arabic).toBe(
      findLibraryItem('Durud Ibrahim')!.arabic
    );
  });

  it('Ayatul Kursi is the whole verse, unchanged from the website copy', () => {
    const full = zikrFullText('Ayatul Kursi', 'en', T.en)!;
    expect(full.arabic).toBe(FULL_PREDEFINED['Ayatul Kursi']!.arabic);
    // Guards the verbatim text (CLAUDE.md rule 2): any edit changes the hash.
    expect(createHash('sha256').update(full.arabic).digest('hex')).toBe(
      '522aeb8ad14860b089103b1645e342c724f0e1d4efc65347577a0835ab7f4c22'
    );
    expect(full.arabic.startsWith(DEFAULT_MEANINGS['Ayatul Kursi']!.arabic)).toBe(true);
    expect(full.meaning).toBe(en.zikr.meanings.ayatulKursiFull);
    expect(zikrFullText('Ayatul Kursi', 'bn', T.bn)!.meaning).toBe(
      bn.zikr.meanings.ayatulKursiFull
    );
  });

  it('a built-in with no fuller form keeps its own wording, untrimmed', () => {
    // The library also holds "SubhanAllah wa bihamdihi", with a shorter meaning: the card's text stays.
    expect(zikrFullText('SubhanAllah wa bihamdihi', 'en', T.en)).toEqual(
      zikrDisplay('SubhanAllah wa bihamdihi', 'en', T.en)
    );
    expect(zikrFullText('Not a zikr', 'en', T.en)).toBeNull();
  });
});
