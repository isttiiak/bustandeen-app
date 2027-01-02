import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'node:fs';
import { PixelRatio } from 'react-native';

import { getSurah, loadSurah, SURAHS } from '@/content/quran/text';
import { EDITIONS, getEdition, loadTranslation } from '@/content/quran/translations';
import { ShareScreen } from '@/features/quran/screens/ShareScreen';
import { firstFit, LEAST, meaningSize, nextFit, SIZES, type Fit } from '@/features/quran/share/fit';
import {
  CARD_WIDTH,
  COLOURINGS,
  colouringOf,
  heightOf,
  LOOK_IDS,
  roomOf,
  SHAPES,
} from '@/features/quran/share/looks';
import {
  ayatOf,
  creditOf,
  lastOf,
  meaningOf,
  MOST_AYAT,
  passageText,
  spotOf,
} from '@/features/quran/share/passage';
import { cardStyleFrom, surprise } from '@/features/quran/share/sharePrefs';
import { dust, starGrid } from '@/features/quran/share/shapes';
import { onScreen } from '@/features/quran/logic/readerText';
import { setLang } from '@/features/settings/langStore';
import { PREF_KEYS, prefStore } from '@/lib/prefs';

// Āyāt as pictures. The Arabic and the translations are always read from the files, never typed here.

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const mockShareImage = jest.fn((..._: unknown[]) => Promise.resolve());
const mockSaveImage = jest.fn((..._: unknown[]) => Promise.resolve());
const mockShareText = jest.fn((_: string) => Promise.resolve());
let mockCan = true;
jest.mock('@/platform/shareImage', () => ({
  get canShareImage() {
    return mockCan;
  },
  get canSaveImage() {
    return mockCan;
  },
  shareImage: (...a: unknown[]) => mockShareImage(...a),
  saveImage: (...a: unknown[]) => mockSaveImage(...a),
  shareText: (t: string) => mockShareText(t),
}));
const mockToast = jest.fn();
jest.mock('@/ui/Overlays', () => ({ useToast: () => ({ show: mockToast }) }));

const EN = 'english_saheeh' as const;
const BN = 'bengali_rwwad' as const;

beforeEach(async () => {
  jest.clearAllMocks();
  mockCan = true;
  prefStore.remove(PREF_KEYS.shareCard);
  prefStore.remove(PREF_KEYS.quranEditions);
  await act(async () => setLang('en'));
});

const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('the pictures', () => {
  const all = LOOK_IDS.flatMap((look) =>
    Array.from({ length: COLOURINGS }, (_, i) => [look, i] as const)
  );

  it.each(all)('%s %i can be read wherever the words stand', (look, i) => {
    const c = colouringOf(look, i);
    // The words lie between the first and the second colour of the ground, or on a panel.
    for (const ground of [c.ground[0], c.ground[1], c.panel ?? c.ground[1]]) {
      expect(contrast(c.text, ground)).toBeGreaterThanOrEqual(7);
      expect(contrast(c.soft, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.accent, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the words of a story out of what the phone draws over it', () => {
    for (const look of LOOK_IDS) {
      const room = roomOf(look, 'story');
      expect(room.top).toBeGreaterThanOrEqual(250);
      expect(room.bottom).toBeGreaterThanOrEqual(300);
    }
  });

  it('leaves the larger part of every card to the words', () => {
    for (const look of LOOK_IDS)
      for (const { id } of SHAPES) {
        const { side, top, bottom } = roomOf(look, id);
        expect(CARD_WIDTH - 2 * side).toBeGreaterThan(CARD_WIDTH * 0.65);
        expect(heightOf(id) - top - bottom).toBeGreaterThan(heightOf(id) * 0.45);
      }
  });

  it('never puts a dot behind the words', () => {
    const words = { side: 100, top: 200, bottom: 900 };
    const dots = [...dust(3, 400, 0, 1080, 3, words).matchAll(/M([\d.-]+) ([\d.-]+)a([\d.]+)/g)];
    expect(dots.length).toBeGreaterThan(50);
    for (const [, x, y, r] of dots) {
      const cx = Number(x) + Number(r);
      const inside = cx > 101 && cx < 979 && Number(y) > 200.1 && Number(y) < 899.9;
      expect(inside).toBe(false);
    }
  });

  it('is drawn the same way every time', () => {
    const words = { side: 1, top: 1, bottom: 2 };
    expect(dust(9, 20, 0, 500, 3, words)).toBe(dust(9, 20, 0, 500, 3, words));
    expect(starGrid(0, 0, 2, 2, 50)).toBe(starGrid(0, 0, 2, 2, 50));
  });
});

describe('what is on a card', () => {
  it('has the āyāt as in their file', () => {
    expect(ayatOf({ surah: 2, from: 255, to: 255 })).toEqual([loadSurah(2).ayahs[254]]);
    expect(ayatOf({ surah: 112, from: 1, to: 4 })).toEqual(loadSurah(112).ayahs);
  });

  it('ends with the surah, and after ten āyāt', () => {
    expect(lastOf({ surah: 112, from: 2, to: 2 })).toBe(4);
    expect(lastOf({ surah: 2, from: 1, to: 1 })).toBe(MOST_AYAT);
    expect(lastOf({ surah: 2, from: 286, to: 286 })).toBe(286);
  });

  it('names the place in the digits of the language', () => {
    expect(spotOf({ surah: 2, from: 255, to: 255 }, 'en')).toBe('2:255');
    expect(spotOf({ surah: 112, from: 1, to: 4 }, 'bn')).toBe('১১২:১-৪');
  });

  it('keeps the footnotes with a translation, and names its source and version', () => {
    const { text, notes } = loadTranslation(EN, 2, 255);
    expect(notes).toBeTruthy();
    expect(meaningOf({ surah: 2, from: 255, to: 255 }, EN)).toEqual({
      ayahs: [{ n: 255, text }],
      notes,
    });
    for (const { key } of EDITIONS) {
      expect(creditOf(key)).toContain('QuranEnc.com');
      expect(creditOf(key)).toContain(getEdition(key).version);
    }
  });

  it('shares as text exactly what is in the files', () => {
    const text = passageText({ surah: 2, from: 255, to: 255 }, [EN, BN], 'en');
    expect(text.startsWith(`${loadSurah(2).ayahs[254]}\n`)).toBe(true);
    expect(text).toContain('2:255');
    for (const key of [EN, BN]) {
      const { text: meaning, notes } = loadTranslation(key, 2, 255);
      expect(text).toContain(meaning);
      if (notes) expect(text).toContain(notes);
      expect(text).toContain(creditOf(key));
    }
  });
});

describe('the size of the words', () => {
  const tries = (letters: number, room: number, editions: Fit['editions']) => {
    const all: Fit[] = [firstFit(letters, room, editions)];
    for (;;) {
      const next = nextFit(all[all.length - 1] as Fit, letters, room);
      if (!next) return all;
      all.push(next);
      expect(all.length).toBeLessThan(100);
    }
  };

  it('shrinks, then leaves out one translation after the other, and then says it is too much', () => {
    const all = tries(400, 800 * 800, [EN, BN]);
    expect([...new Set(all.map((f) => f.editions.length))]).toEqual([2, 1, 0]);
    expect(all.filter((f) => f.over)).toHaveLength(1);
    expect(all[all.length - 1]?.over).toBe(true);
  });

  it('never goes below what can be read', () => {
    for (const letters of [10, 90, 400, 1213, 9000])
      for (const f of tries(letters, 800 * 700, [EN])) {
        const px = SIZES[f.size] ?? 0;
        expect(px).toBeGreaterThanOrEqual(f.editions.length ? LEAST.withMeaning : LEAST.alone);
        expect(meaningSize(px)).toBeGreaterThanOrEqual(22);
      }
  });
});

describe('the look that is remembered', () => {
  it('reads what it wrote and mends what it does not know', () => {
    expect(cardStyleFrom('{"look":"sea","colour":2,"shape":"story"}')).toEqual({
      look: 'sea',
      colour: 2,
      shape: 'story',
    });
    const first = { look: 'mihrab', colour: 0, shape: 'portrait' };
    for (const bad of [undefined, '', 'null', '[]', '{"look":"cat","colour":9,"shape":"round"}'])
      expect(cardStyleFrom(bad)).toEqual(first);
  });

  it('surprises with another picture and keeps the shape', () => {
    for (const roll of [0, 0.5, 0.999]) {
      const next = surprise({ look: 'sea', colour: 0, shape: 'square' }, () => roll);
      expect(next.look).not.toBe('sea');
      expect(next.shape).toBe('square');
      expect(next.colour).toBeLessThan(COLOURINGS);
    }
  });
});

describe('the share page', () => {
  const layout = (height: number) =>
    fireEvent(screen.getByTestId('share-words', { includeHiddenElements: true }), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height } },
    });
  const hidden = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
  const open = async (surah: number, ayah: number) => {
    await render(<ShareScreen spot={{ surah, ayah }} onBack={jest.fn()} />);
  };
  const disabled = (id: string) => screen.getByTestId(id).props.accessibilityState?.disabled;

  it('shows the āyah unchanged, with the translation of the language', async () => {
    await open(94, 5);
    expect(hidden('share-arabic')).toHaveTextContent(onScreen(loadSurah(94).ayahs[4] ?? ''));
    expect(hidden(`share-meaning-${EN}`)).toHaveTextContent(loadTranslation(EN, 94, 5).text);
  });

  it('draws the card 1080 pixels wide, whatever the screen', async () => {
    await open(94, 5);
    expect(hidden('share-card')).toHaveStyle({
      width: 1080 / PixelRatio.get(),
      height: 1350 / PixelRatio.get(),
    });
  });

  it('shares only a card whose words have been measured', async () => {
    await open(94, 5);
    await fireEvent.press(screen.getByTestId('share-image'));
    expect(mockShareImage).not.toHaveBeenCalled();
    await layout(100);
    await fireEvent.press(screen.getByTestId('share-image'));
    expect(mockShareImage).toHaveBeenCalledWith(
      expect.anything(),
      'bustandeen-94-5',
      expect.stringContaining('94:5')
    );
    await fireEvent.press(screen.getByTestId('share-save'));
    expect(mockSaveImage).toHaveBeenCalledWith(expect.anything(), 'bustandeen-94-5');
    expect(mockToast).toHaveBeenCalledWith('Saved to your pictures', 'success');
  });

  it('leaves a translation out whole, says so, and shares no card that is too full', async () => {
    await open(2, 282);
    for (let i = 0; i < 60 && !screen.queryByTestId('share-note'); i++) await layout(9999);
    expect(screen.queryByTestId(`share-meaning-${EN}`, { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('share-note')).toHaveTextContent(/This āyah is too long/);
    await fireEvent.press(screen.getByTestId('share-image'));
    expect(mockShareImage).not.toHaveBeenCalled();
  });

  it('says so when the picture cannot be made', async () => {
    mockShareImage.mockRejectedValueOnce(new Error('no'));
    await open(94, 5);
    await layout(100);
    await fireEvent.press(screen.getByTestId('share-image'));
    expect(mockToast).toHaveBeenCalledWith(expect.stringMatching(/could not be made/), 'warning');
  });

  it('takes more āyāt, up to the end of the surah', async () => {
    await open(112, 3);
    await layout(100);
    await fireEvent.press(screen.getByTestId('share-more'));
    expect(screen.getByText('Āyāt 3 to 4')).toBeTruthy();
    expect(disabled('share-more') ?? screen.getByTestId('share-more').props.disabled).toBeTruthy();
    await layout(100);
    await fireEvent.press(screen.getByTestId('share-image'));
    expect(mockShareImage.mock.calls[0]?.[1]).toBe('bustandeen-112-3-4');
  });

  it('remembers the picture, the colours and the shape', async () => {
    await open(94, 5);
    await fireEvent.press(screen.getByTestId('look-garden'));
    await fireEvent.press(screen.getByTestId('colour-2'));
    await fireEvent.press(screen.getByText('Story'));
    expect(cardStyleFrom(prefStore.getString(PREF_KEYS.shareCard))).toEqual({
      look: 'garden',
      colour: 2,
      shape: 'story',
    });
  });

  it('offers only the text where no picture can be made', async () => {
    mockCan = false;
    await open(94, 5);
    expect(screen.queryByTestId('share-image')).toBeNull();
    await fireEvent.press(screen.getByTestId('share-text'));
    expect(mockShareText.mock.calls[0]?.[0]).toContain(loadSurah(94).ayahs[4]);
  });

  it('says so when there is no such āyah', async () => {
    await open(112, 9);
    expect(screen.getByText('This surah could not be opened')).toBeTruthy();
    expect(getSurah(112)?.ayahs).toBe(4);
    expect(SURAHS).toHaveLength(114);
  });
});

it('gives other apps nothing but the pictures made for sharing', () => {
  const at = 'modules/bustan-share/android/src/main';
  const paths = readFileSync(`${at}/res/xml/bustan_share_paths.xml`, 'utf8');
  expect(paths.match(/<[a-z-]+ name=/g)).toEqual(['<cache-path name=']);
  expect(paths).toContain('path="share/"');
  const manifest = readFileSync(`${at}/AndroidManifest.xml`, 'utf8');
  expect(manifest).toContain('android:exported="false"');
  expect(manifest).not.toContain('uses-permission');
  expect(readdirSync('modules')).toContain('bustan-share');
});
