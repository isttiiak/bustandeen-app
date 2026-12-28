import { Children, type ReactNode } from 'react';
import {
  StyleSheet,
  Text as RNText,
  type TextProps as RNTextProps,
  type TextStyle,
} from 'react-native';

import { fonts } from '@/theme/fonts';

// The one text component (docs/06-UI-DESIGN.md section 3). Variants follow the type scale
// 12, 14, 16, 18, 20, 24, 30, 36 sp. Latin text uses El Messiri (headings) or Plus Jakarta Sans;
// text containing Bangla uses Noto Sans Bengali, so a Bangla line never falls back to the system font.
// Arabic uses Bustandeen Naskh: the whole text when it is Arabic, or only the Arabic words of a mixed line.

export const textVariants = [
  'display',
  'h1',
  'h2',
  'title',
  'lead',
  'body',
  'small',
  'caption',
] as const;
export type TextVariant = (typeof textVariants)[number];

export type TextTone =
  | 'ink'
  | 'muted'
  | 'faint'
  | 'gold'
  | 'emerald'
  | 'info'
  | 'warm'
  | 'pink'
  | 'danger'
  | 'onColor'
  | 'hero'
  | 'heroGold'
  | 'heroPink'
  | 'heroGood';
export type TextWeight = 'regular' | 'medium' | 'semibold' | 'bold';
export type TextScript = 'latin' | 'bangla';

interface VariantSpec {
  size: number;
  /** Latin line height; Bangla uses 1.65 x size (doc 06: 1.6-1.7). */
  line: number;
  heading: boolean;
  weight: TextWeight;
  /** Largest system font scale this variant follows; hero text stops sooner so layouts hold. */
  maxScale: number;
}

export const variantSpecs: Record<TextVariant, VariantSpec> = {
  display: { size: 36, line: 48, heading: true, weight: 'bold', maxScale: 1.5 },
  h1: { size: 30, line: 42, heading: true, weight: 'bold', maxScale: 1.5 },
  h2: { size: 24, line: 34, heading: true, weight: 'bold', maxScale: 1.8 },
  title: { size: 20, line: 28, heading: false, weight: 'semibold', maxScale: 2 },
  lead: { size: 18, line: 27, heading: false, weight: 'regular', maxScale: 2 },
  body: { size: 16, line: 24, heading: false, weight: 'regular', maxScale: 2 },
  small: { size: 14, line: 21, heading: false, weight: 'regular', maxScale: 2 },
  caption: { size: 12, line: 18, heading: false, weight: 'regular', maxScale: 2 },
};

/** For a short label in a place of fixed width (a tab, a mark on an arc): larger text would break inside a word. */
export const LABEL_MAX_SCALE = 1.3;

export const BANGLA_LINE_RATIO = 1.65;
export const BANGLA_TIGHT_RATIO = 1.35;
/** Fully vowelled Arabic outside the reader needs up to 1.84 x its size; a name without vowel signs 1.2. */
export const ARABIC_LINE_RATIO = 1.9;
export const ARABIC_TIGHT_RATIO = 1.5;

// Literal class names so Tailwind can see them. `muted` and `faint` are the ink opacity steps of
// doc 06 section 1 (70 and 50). `faint` reaches only about 3:1 (2.9:1 on the light hero), so it is for decoration and
// placeholders, never for information; a test checks both steps in both themes.
const toneClass: Record<TextTone, string> = {
  ink: 'text-ink',
  muted: 'text-ink/70',
  faint: 'text-ink/50',
  gold: 'text-gold',
  emerald: 'text-emerald',
  /** Voluntary prayers (nafl, Tahajjud), as on the website. */
  info: 'text-info',
  warm: 'text-warm',
  pink: 'text-pink',
  danger: 'text-danger',
  /** Always-white text on a solid coloured fill. */
  onColor: 'text-on-color',
  /** Text on the hero card: it has its own ink because the hero is light in the mixed theme. */
  hero: 'text-hero-ink',
  /** Gold on the hero card (the page gold can be too dark or too light there). */
  heroGold: 'text-hero-gold',
  /** Her days on the hero card. */
  heroPink: 'text-hero-pink',
  /** Green on the hero card. */
  heroGood: 'text-hero-good',
};

const weightValue: Record<TextWeight, TextStyle['fontWeight']> = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
};

const BANGLA = /[ঀ-৿]/;

/** True when the visible text contains Bangla letters. Only plain string children are scanned. */
export function containsBangla(children: unknown): boolean {
  if (typeof children === 'string') return BANGLA.test(children);
  if (Array.isArray(children)) return children.some(containsBangla);
  return false;
}

// The blocks Arabic is written in, with the honorifics (U+FDFA is the salawat).
const AR = '\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFC';
const ARABIC = new RegExp(`[${AR}]`);
/** Arabic words standing together, with the spaces and joiners between them. */
const ARABIC_RUN = new RegExp(`([${AR}](?:[${AR}\\s\\u200C-\\u200F]*[${AR}])?)`);
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** True when Arabic is the only script in the text. Punctuation does not count. */
export function isArabic(children: unknown): boolean {
  const text = Array.isArray(children) ? children.join('') : children;
  if (typeof text !== 'string' || !ARABIC.test(text)) return false;
  if (Array.isArray(children) && children.some((c) => typeof c === 'object' && c)) return false;
  return !text.split(ARABIC_RUN).some((part, i) => i % 2 === 0 && LETTER_OR_DIGIT.test(part));
}

/** The Arabic words of a mixed line in their own font: the line's font has no Arabic, and the phone's own would draw them. */
function withArabicRuns(children: ReactNode): ReactNode {
  if (Array.isArray(children))
    return children.some((c) => typeof c === 'string' && ARABIC.test(c))
      ? Children.map(children, withArabicRuns)
      : children;
  if (typeof children !== 'string' || !ARABIC.test(children)) return children;
  return children.split(ARABIC_RUN).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : (
      <RNText key={i} style={arabicRun}>
        {part}
      </RNText>
    )
  );
}
const arabicRun: TextStyle = {
  fontFamily: fonts.arabic,
  fontWeight: '400',
  fontStyle: 'normal',
};

// Transliteration letters (ā, ḥ, ṣ and the like). El Messiri has none of them, so a heading that uses one
// would borrow a heavier letter from the system font in the middle of a word.
const TRANSLITERATION = /[\u0100-\u017F\u02B0-\u02FF\u1E00-\u1EFF]/;

function containsTransliteration(children: unknown): boolean {
  if (typeof children === 'string') return TRANSLITERATION.test(children);
  if (Array.isArray(children)) return children.some(containsTransliteration);
  return false;
}

/**
 * Where Bangla text must shrink to its content (button labels, chips, row items), Android measures
 * it about 2.5% narrower than it draws it and wraps the last word onto a second line that the
 * parent has no height for (doc 06 section 3). Padding does not help (it is outside the text's
 * width), so the string gets trailing no-break spaces: they count in the measured width, add no
 * visible mark and are trimmed by screen readers and test queries.
 */
export function withBanglaSlack(children: ReactNode, centered = false): ReactNode {
  if (typeof children !== 'string') return children;
  const pad = '\u00A0'.repeat(Math.max(1, Math.ceil(children.length * 0.085)));
  // Centred text gets the same slack on both sides, so its middle does not move.
  return centered ? pad + children + pad : children + pad;
}

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  weight?: TextWeight;
  /** Set when the text is not a plain string (nested elements), so the right font is used. */
  script?: TextScript;
  /** Use the heading font (El Messiri) for a non-heading variant, e.g. a section title. */
  display?: boolean;
  /** Single-line control label (button, chip, tab): Bangla gets a tighter line height so the label
   *  sits in the middle of its control instead of near the top. */
  tight?: boolean;
  /** The text takes its parent's whole width and may wrap: it needs no Bangla slack, which would push
   *  the lines of a wrapped, centred heading off centre. Use with `self-stretch`. */
  fullWidth?: boolean;
  /** Tabular figures: use for times and counts so digits do not jump. */
  tabular?: boolean;
}

export function Text({
  variant = 'body',
  tone = 'ink',
  weight,
  script,
  tabular,
  display,
  tight,
  fullWidth,
  className,
  style,
  children,
  accessibilityRole,
  ...rest
}: TextProps) {
  const spec = variantSpecs[variant];
  const arabic = isArabic(children);
  const bangla =
    !arabic && (script ?? (containsBangla(children) ? 'bangla' : 'latin')) === 'bangla';
  const own = StyleSheet.flatten(style);

  const centered = !!className?.includes('text-center') || own?.textAlign === 'center';

  const base: TextStyle = {
    fontFamily: arabic
      ? fonts.arabic
      : bangla
        ? fonts.bangla
        : (spec.heading || display) && !containsTransliteration(children)
          ? fonts.display
          : fonts.body,
    fontSize: spec.size,
    lineHeight: arabic
      ? Math.round((own?.fontSize ?? spec.size) * (tight ? ARABIC_TIGHT_RATIO : ARABIC_LINE_RATIO))
      : bangla
        ? Math.round(spec.size * (tight ? BANGLA_TIGHT_RATIO : BANGLA_LINE_RATIO))
        : spec.line,
    fontWeight: arabic ? '400' : weightValue[weight ?? spec.weight],
    ...(tabular ? { fontVariant: ['tabular-nums'] } : null),
    // Bangla text may shrink to its content only with the trailing slack of `withBanglaSlack`
    // (found on Android 16 with the earlier Bangla font, Android 10 does not do it; doc 06 section 3).
    ...(bangla ? { flexShrink: 1 } : null),
  };

  return (
    <RNText
      accessibilityRole={accessibilityRole ?? (spec.heading ? 'header' : undefined)}
      maxFontSizeMultiplier={spec.maxScale}
      className={className ? `${toneClass[tone]} ${className}` : toneClass[tone]}
      style={[base, style]}
      {...rest}
    >
      {arabic
        ? children
        : withArabicRuns(bangla && !fullWidth ? withBanglaSlack(children, centered) : children)}
    </RNText>
  );
}
