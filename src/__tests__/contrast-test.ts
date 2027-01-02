import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { themeNames, tokens, type ColorName, type Rgb, type ThemeName } from '@/theme/tokens';
import { SELECTION_ALPHA } from '@/ui/TextBox';

// WCAG 2.2 AA for the colour pairs the app draws, in every theme: 4.5:1 for text, 3:1 for what shows that something can be
// tapped, chosen or typed in (doc 06 section 1). A new colour or a changed one has to pass here first.

const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const over = (top: Rgb, alpha: number, under: Rgb): Rgb => {
  const mix = (i: 0 | 1 | 2) => top[i] * alpha + under[i] * (1 - alpha);
  return [mix(0), mix(1), mix(2)];
};

/** `ink/70` over `deep`, as the class names write it. */
type Paint = ColorName | `${ColorName}/${number}`;
const paint = (theme: ThemeName, name: Paint, under: Rgb): Rgb => {
  const [token, percent] = name.split('/') as [ColorName, string | undefined];
  return over(tokens[theme][token], percent ? Number(percent) / 100 : 1, under);
};
/** A surface: the last paint lies on the ones before it. */
const surface = (theme: ThemeName, layers: readonly Paint[]) =>
  layers.reduce<Rgb>((under, name) => paint(theme, name, under), [0, 0, 0]);

const PAGES: readonly (readonly Paint[])[] = [['void'], ['deep'], ['surface']];
const PICKED: readonly (readonly Paint[])[] = [
  ['void', 'emerald/15'],
  ['deep', 'emerald/15'],
];
const READER: readonly (readonly Paint[])[] = [['reader-from'], ['reader-via'], ['reader-to']];

// A selected text: the field (`surface/50` on a card or in the Kaza debt card) under the light green of `TextBox`.
const SELECTED = `emerald/${SELECTION_ALPHA * 100}` as Paint;
const SELECTIONS: readonly (readonly Paint[])[] = [
  ['void', 'surface/50', SELECTED],
  ['deep', 'surface/50', SELECTED],
  ['void', 'gold/5', 'surface/50', SELECTED],
];

const TEXT: readonly { text: readonly Paint[]; on: readonly (readonly Paint[])[] }[] = [
  {
    text: ['ink', 'ink/70', 'emerald', 'gold', 'info', 'warm', 'pink', 'danger'],
    on: PAGES,
  },
  { text: ['ink', 'ink/70', 'emerald'], on: PICKED },
  { text: ['ink'], on: SELECTIONS },
  { text: ['pink'], on: [['deep', 'pink/15']] },
  { text: ['gold'], on: [['deep', 'gold/15']] },
  { text: ['hero-ink', 'hero-ink/70', 'hero-gold', 'hero-danger', 'hero-pink'], on: [['hero']] },
  { text: ['reader-text', 'reader-soft', 'reader-note', 'gold'], on: READER },
  { text: ['on-color'], on: [['emerald-dim']] },
  // The check in a filled mark.
  { text: ['void'], on: [['emerald']] },
];

const CONTROLS: readonly { line: readonly Paint[]; on: readonly (readonly Paint[])[] }[] = [
  // `edge` is the border of a control and the track of a switch that is off.
  { line: ['edge'], on: [...PAGES, ...READER] },
  // What is chosen, a field being typed in, a switch that is on, the main button.
  { line: ['emerald'], on: [...PAGES, ...PICKED, ...READER] },
  { line: ['pink', 'gold', 'danger'], on: PAGES },
  // The knob of a switch that is off.
  { line: ['on-color'], on: [['edge']] },
  { line: ['hero-ink/60', 'hero-pink'], on: [['hero']] },
];

const fails = (theme: ThemeName, least: number, tops: readonly Paint[], on: readonly Paint[]) => {
  const under = surface(theme, on);
  return tops
    .map((top) => ({ top, ratio: contrast(paint(theme, top, under), under) }))
    .filter(({ ratio }) => ratio < least)
    .map(({ top, ratio }) => `${top} on ${on.join(' + ')}: ${ratio.toFixed(2)}`);
};

describe.each(themeNames)('contrast in %s', (theme) => {
  it('text is at least 4.5:1', () => {
    expect(TEXT.flatMap(({ text, on }) => on.flatMap((s) => fails(theme, 4.5, text, s)))).toEqual(
      []
    );
  });

  it('what can be tapped, chosen or typed in is at least 3:1', () => {
    expect(CONTROLS.flatMap(({ line, on }) => on.flatMap((s) => fails(theme, 3, line, s)))).toEqual(
      []
    );
  });
});

describe('the screens', () => {
  const root = path.resolve(__dirname, '../features');
  const files = (readdirSync(root, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => ({ f, code: readFileSync(path.join(root, f), 'utf8') }));

  it('type only into the shared text field, which has the clear border and the ring', () => {
    expect(files.filter(({ code }) => /<TextInput\b/.test(code)).map(({ f }) => f)).toEqual([]);
  });

  it('show a chosen tile with its ring', () => {
    const bare = files.filter(
      ({ code }) => /\b(pickedBox|dayBox)\(/.test(code) && !/\bpickedShadow\(/.test(code)
    );
    expect(bare.map(({ f }) => f)).toEqual([]);
  });
});
