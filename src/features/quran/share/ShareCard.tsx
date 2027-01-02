import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, View, type TextStyle, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { getSurah } from '@/content/quran/text';
import { getEdition, type EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { fonts } from '@/theme/fonts';
import { Text } from '@/ui/Text';

import { onScreen, splitLastWord } from '../logic/readerText';
import { firstFit, meaningSize, nextFit, notesSize, SIZES, type Fit } from './fit';
import { CARD_WIDTH, colouringOf, heightOf, roomOf, type Colouring } from './looks';
import { ayatOf, creditOf, meaningOf, whereOf, type Passage } from './passage';
import { ShareArt } from './ShareArt';
import type { CardStyle } from './sharePrefs';
import { dot, star8 } from './shapes';

/** Height kept for the small print at the bottom. */
const SMALL_PRINT = 92;

/** How the words came to stand on the card. Null while they are being measured. */
export type Outcome = Pick<Fit, 'editions' | 'over'> | null;

/**
 * The card as it is sent: 1080 pixels wide on every phone, whatever its screen, and never in the phone's own text size. To show it
 * smaller, scale the view around it. Sizes below are in pixels of the picture; `px` turns them into the screen's units.
 */
export function ShareCard({
  ref,
  passage,
  editions,
  style: { look, colour, shape },
  onOutcome,
}: {
  ref?: Ref<ViewInstance>;
  passage: Passage;
  editions: readonly EditionKey[];
  style: CardStyle;
  onOutcome?: (outcome: Outcome) => void;
}) {
  const { i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const px = (n: number) => n / PixelRatio.get();
  const c = colouringOf(look, colour);
  const room = roomOf(look, shape);
  const height = heightOf(shape);
  const wide = CARD_WIDTH - 2 * room.side;
  const high = height - room.top - room.bottom - SMALL_PRINT;
  const ayat = ayatOf(passage);
  const letters = ayat.join(' ').length;

  // Tried from large to small until it fits. Another passage, translation or shape starts anew; another colour does not.
  const key = [passage.surah, passage.from, passage.to, editions.join(), look, shape, lang].join();
  const [tried, setTried] = useState<{ key: string; fit: Fit; done: boolean } | null>(null);
  const now =
    tried?.key === key
      ? tried
      : { key, fit: firstFit(letters, wide * high, editions), done: false };
  const { fit, done } = now;
  const measured = (tall: number) => {
    if (done) return;
    const next = tall > px(high) + 1 ? nextFit(fit, letters, wide * high) : null;
    setTried({ key, fit: next ?? fit, done: !next });
    onOutcome?.(next ? null : { editions: fit.editions, over: fit.over });
  };

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width: px(CARD_WIDTH), height: px(height), backgroundColor: c.ground[1] }}
      testID="share-card"
    >
      <ShareArt look={look} colour={colour} shape={shape} width={px(CARD_WIDTH)} />
      <View
        style={{
          position: 'absolute',
          start: px(room.side),
          top: px(room.top),
          width: px(wide),
          height: px(high),
          justifyContent: 'center',
          opacity: done ? 1 : 0,
        }}
      >
        {/* A new view for each try: one that came out as high as the last would not be measured again. */}
        <View
          key={`${key}:${fit.size}:${fit.editions.length}:${fit.over}`}
          onLayout={(e) => measured(e.nativeEvent.layout.height)}
          testID="share-words"
        >
          <Words passage={passage} ayat={ayat} fit={fit} c={c} px={px} lang={lang} />
        </View>
      </View>
      <View
        style={{
          position: 'absolute',
          start: px(room.side),
          bottom: px(room.bottom),
          width: px(wide),
          height: px(SMALL_PRINT),
          justifyContent: 'flex-end',
          alignItems: 'center',
        }}
      >
        <Small c={c} size={23} px={px} style={{ color: c.accent, fontWeight: '700' }}>
          bustandeen.com
        </Small>
        <Small c={c} size={18} px={px}>
          {[...fit.editions.map(creditOf), 'Tanzil.net'].join(' · ')}
        </Small>
      </View>
    </View>
  );
}

type Px = (n: number) => number;

function Words({
  passage,
  ayat,
  fit,
  c,
  px,
  lang,
}: {
  passage: Passage;
  ayat: readonly string[];
  fit: Fit;
  c: Colouring;
  px: Px;
  lang: Lang;
}) {
  const size = SIZES[fit.size] ?? 0;
  const gap = Math.round(size * 0.42);
  return (
    <View style={{ alignItems: 'center', rowGap: px(gap) }}>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: fonts.arabic,
          fontSize: px(Math.max(30, Math.min(46, size * 0.62))),
          lineHeight: px(Math.max(30, Math.min(46, size * 0.62)) * 1.5),
          color: c.accent,
          writingDirection: 'rtl',
        }}
      >
        {getSurah(passage.surah)?.arabic}
      </Text>
      <Text
        allowFontScaling={false}
        style={{
          alignSelf: 'stretch',
          fontFamily: fonts.arabic,
          fontSize: px(size),
          lineHeight: px(size * 1.92),
          fontWeight: '400',
          color: c.text,
          writingDirection: 'rtl',
          textAlign: 'center',
          // The highest marks stand above the line; Android cuts a text at its own box.
          paddingVertical: px(size * 0.3),
          marginVertical: px(size * -0.3),
        }}
        // No word alone on the last line. Android only, as the pictures are.
        textBreakStrategy="balanced"
        testID="share-arabic"
      >
        {ayat.length === 1
          ? onScreen(ayat[0] ?? '')
          : ayat.map((text, i) => (
              <Numbered
                key={i}
                text={text}
                n={passage.from + i}
                size={size}
                c={c}
                px={px}
                lang={lang}
              />
            ))}
      </Text>
      <Divider c={c} px={px} />
      {fit.editions.map((edition) => (
        <MeaningWords key={edition} passage={passage} edition={edition} size={size} c={c} px={px} />
      ))}
      <Small c={c} size={30} px={px} style={{ color: c.accent, fontWeight: '700' }}>
        {whereOf(passage, lang)}
      </Small>
    </View>
  );
}

/** An āyah among others, with its number in a ring, held on the line of its last word. */
function Numbered({
  text,
  n,
  size,
  c,
  px,
  lang,
}: {
  text: string;
  n: number;
  size: number;
  c: Colouring;
  px: Px;
  lang: Lang;
}) {
  const [words, last] = splitLastWord(onScreen(text));
  const ring = Math.round(size * 0.82);
  return (
    <>
      {words}
      {last}
      {'\u00A0'}
      <View
        style={{
          width: px(n > 99 ? ring * 1.3 : ring),
          height: px(ring),
          borderRadius: px(ring / 2),
          borderWidth: px(Math.max(2, size * 0.045)),
          borderColor: c.accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Small c={c} size={size * 0.36} px={px} style={{ color: c.accent, fontWeight: '700' }}>
          {digits(n, lang)}
        </Small>
      </View>{' '}
    </>
  );
}

/** A translation whole, with the footnotes that belong to it. */
function MeaningWords({
  passage,
  edition,
  size,
  c,
  px,
}: {
  passage: Passage;
  edition: EditionKey;
  size: number;
  c: Colouring;
  px: Px;
}) {
  const { ayahs, notes } = meaningOf(passage, edition);
  const bangla = getEdition(edition).lang === 'bn';
  const words = (at: number): TextStyle => ({
    fontSize: px(at),
    lineHeight: px(at * (bangla ? 1.62 : 1.5)),
    color: c.soft,
    textAlign: 'center',
  });
  const script = bangla ? 'bangla' : 'latin';
  return (
    <View style={{ alignSelf: 'stretch', rowGap: px(size * 0.2) }}>
      <Text
        allowFontScaling={false}
        fullWidth
        weight="medium"
        textBreakStrategy="balanced"
        script={script}
        style={words(meaningSize(size))}
        testID={`share-meaning-${edition}`}
      >
        {ayahs
          .map(({ n, text }) =>
            ayahs.length > 1 ? `(${digits(n, bangla ? 'bn' : 'en')}) ${text}` : text
          )
          .join(' ')}
      </Text>
      {notes ? (
        <Text
          allowFontScaling={false}
          fullWidth
          script={script}
          style={words(notesSize(size))}
          testID={`share-notes-${edition}`}
        >
          {notes}
        </Text>
      ) : null}
    </View>
  );
}

function Divider({ c, px }: { c: Colouring; px: Px }) {
  return (
    <Svg width={px(300)} height={px(28)} viewBox="0 0 300 28">
      <Path d="M0 14H118M182 14H300" stroke={c.accent} strokeWidth={2} opacity={0.6} />
      <Path d={star8(150, 14, 13) + dot(128, 14, 3) + dot(172, 14, 3)} fill={c.accent} />
    </Svg>
  );
}

/** One line of small words: a reference, a source. */
function Small({
  c,
  size,
  px,
  style,
  children,
}: {
  c: Colouring;
  size: number;
  px: Px;
  style?: TextStyle;
  children: string;
}) {
  return (
    <Text
      tight
      fullWidth
      allowFontScaling={false}
      style={[
        { fontSize: px(size), lineHeight: px(size * 1.5), color: c.soft, textAlign: 'center' },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
