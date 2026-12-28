import { memo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text as RNText, View, type TextProps } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { banglaFont, fonts } from '@/theme/fonts';
import { Text } from '@/ui/Text';

import { onScreen, splitLastWord } from '../logic/readerText';

// The Quran's words on screen (CLAUDE.md rule 2): the file's text, with `onScreen` as the only change. `Text` of src/ui is not
// used for the words, because it picks its font from the script and pads Bangla.

/** Large system text enlarges the Arabic too, on top of the size chosen in the reader. */
const MAX_SCALE = 1.5;

/** Room above and below the words, in sizes, given back as margin. Android cuts a text at its own box, and the marks of a
 * word such as ءَأَٰلِهَتُنَا (43:58) stand higher than the line. */
const MARK_ROOM = 0.3;
/** The Page view's lines hold the highest word by themselves; room there would take taps meant for the next stretch. */
const PAGE_LINE = 2.25;

/** Arabic text, right to left. */
export function ArabicText({
  children,
  size,
  line = 2.1,
  align = 'right',
  onHero,
  ...rest
}: {
  children: ReactNode;
  size: number;
  line?: number;
  align?: 'right' | 'center';
  /** On an arch: Sand is a light theme whose arches are dark. */
  onHero?: boolean;
} & Pick<TextProps, 'accessibilityLabel' | 'numberOfLines' | 'onTextLayout' | 'testID'>) {
  const room = line >= PAGE_LINE ? 0 : Math.round(size * MARK_ROOM);
  return (
    <RNText
      maxFontSizeMultiplier={MAX_SCALE}
      accessibilityLanguage="ar"
      className={onHero ? 'text-hero-ink' : 'text-reader-text'}
      style={{
        fontFamily: fonts.arabic,
        fontSize: size,
        lineHeight: Math.round(size * line),
        fontWeight: '400',
        writingDirection: 'rtl',
        textAlign: align,
        paddingVertical: room,
        marginVertical: -room,
      }}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** The āyah's number in its ring, inside the line; green once it has been counted (web). */
function AyahNumber({ n, counted }: { n: number; counted: boolean }) {
  const { i18n } = useTranslation();
  return (
    <View
      className={`items-center justify-center rounded-full border-[1.5px] ${
        counted ? 'border-emerald bg-emerald/20' : 'border-gold/60'
      }`}
      // A set width: a view inside text ignores a minimum one.
      style={{ height: 28, width: n > 99 ? 38 : 28 }}
    >
      <Text
        tight
        variant="caption"
        weight="bold"
        tone={counted ? 'emerald' : 'gold'}
        tabular
        script="latin"
        maxFontSizeMultiplier={1.1}
        // `script` keeps the Bangla slack out of the ring, so the digits need their font from here.
        style={{ fontSize: 11, lineHeight: 15, ...banglaFont(i18n.language) }}
      >
        {digits(n, i18n.language as Lang)}
      </Text>
    </View>
  );
}

/** An āyah and its number, held on the line of the last word by a no-break space. */
export function AyahWords({
  text,
  n,
  counted = false,
}: {
  text: string;
  n: number;
  counted?: boolean;
}) {
  const [words, last] = splitLastWord(onScreen(text));
  return (
    <>
      {words}
      {last}
      {'\u00A0'}
      <AyahNumber n={n} counted={counted} />
    </>
  );
}

/** A stretch of the Page view: Arabic only, one āyah running on into the next. A tap picks an āyah. */
export const PageText = memo(function PageText({
  ayahs,
  surah,
  from,
  size,
  picked,
  reciting,
  onPick,
  onTextLayout,
}: {
  ayahs: readonly string[];
  surah: number;
  /** Number of the first of them. */
  from: number;
  size: number;
  /** The picked āyah, if it is one of these. */
  picked: number | null;
  /** The āyah being recited, if it is one of these. */
  reciting: number | null;
  onPick: (surah: number, ayah: number) => void;
  onTextLayout?: TextProps['onTextLayout'];
}) {
  const { i18n } = useTranslation();
  // Not justified as on the website: Android then moves the words but not the number rings, which land on the text.
  // What each āyah adds after its words is counted in `placeLines` (TAIL).
  return (
    <ArabicText
      size={size}
      line={PAGE_LINE}
      onTextLayout={onTextLayout}
      accessibilityLabel={
        ayahs.length === 1 ? `${ayahs[0]} ${digits(from, i18n.language as Lang)}` : undefined
      }
    >
      {ayahs.map((text, i) => {
        const n = from + i;
        return (
          <RNText
            key={n}
            suppressHighlighting
            onPress={() => onPick(surah, n)}
            className={n === picked ? 'bg-gold/20' : n === reciting ? 'bg-emerald/20' : ''}
            testID={`page-ayah-${surah}:${n}`}
          >
            <AyahWords text={text} n={n} />{' '}
          </RNText>
        );
      })}
    </ArabicText>
  );
});
