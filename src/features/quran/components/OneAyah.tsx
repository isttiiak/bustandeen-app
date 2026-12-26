import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { QuranDua } from '@/content/quran/special';
import { getSurah, loadSurah, type AyahSpot } from '@/content/quran/text';
import type { EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { useCopyAyah } from '../hooks/useCopyAyah';
import { surahName } from '../logic/names';
import { onScreen } from '../logic/readerText';
import type { useAyahMarks } from '../hooks/useAyahMarks';
import type { Recitation } from '../hooks/useRecitation';
import { ArabicText } from './ArabicText';
import { AyahActions } from './AyahActions';
import { AyahMeaning } from './AyahMeaning';
import { DuaStory } from './DuaStory';
import { MeaningCredit } from './MeaningCredit';
import { TanzilCredit } from './TanzilCredit';
import { TranslitCredit, TranslitLine } from './Transliteration';

/** One āyah at a time, with Previous and Next (web `ReaderAyahPane`). The two stay at the bottom of the screen. */
export function OneAyah({
  spot,
  size,
  meaningSize,
  editions,
  inOrder = false,
  marks,
  onNote,
  onTafsir,
  translit,
  dua,
  recitation,
  onNext,
  onPrevious,
  onSurah,
}: {
  spot: AyahSpot;
  size: number;
  meaningSize: number;
  editions: readonly EditionKey[];
  /** The khatam goes forward only: no surah before this one. */
  inOrder?: boolean;
  marks: ReturnType<typeof useAyahMarks>;
  onNote: (surah: number, ayah: number) => void;
  onTafsir: (surah: number, ayah: number) => void;
  /** The transliteration of the surah, when it is on and here. */
  translit?: readonly string[];
  /** Opened from this dua: its story stands under its āyāt. */
  dua?: QuranDua;
  recitation: Recitation;
  /** On past this āyah; from the last one, past the surah. */
  onNext: () => void;
  onPrevious: () => void;
  onSurah: (surah: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const insets = useSafeAreaInsets();
  const copy = useCopyAyah();
  const { surah, ayah } = spot;
  const { reciting } = recitation;
  const { ayahs, bismillah } = loadSurah(surah);
  const meta = getSurah(surah);
  const text = ayahs[ayah - 1] ?? '';
  const n = digits(ayah, lang);
  const atEnd = ayah >= ayahs.length;

  return (
    <View className="flex-1">
      <ScrollView
        // A new āyah starts at its top.
        key={`${surah}:${ayah}`}
        className="flex-1"
        contentContainerClassName="w-full max-w-[640px] grow self-center justify-center gap-5 px-5 py-6"
        testID="one-ayah"
      >
        {meta ? (
          <View className="items-center gap-0.5">
            <ArabicText size={22} line={1.8} align="center">
              {meta.arabic}
            </ArabicText>
            <Text
              variant="small"
              tone="muted"
              tabular
              fullWidth
              className="self-stretch text-center"
            >
              {[surahName(meta, lang), lang === 'bn' ? null : meta.meaning]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        ) : null}
        {ayah === 1 && bismillah ? (
          <ArabicText size={size} line={2} align="center">
            {bismillah}
          </ArabicText>
        ) : null}
        <ArabicText
          size={size}
          align="center"
          accessibilityLabel={`${text} ${n}`}
          testID="one-ayah-text"
        >
          {onScreen(text)}
        </ArabicText>
        <TranslitLine centered text={translit?.[ayah - 1]} />
        <AyahMeaning centered surah={surah} ayah={ayah} editions={editions} size={meaningSize} />
        <AyahActions
          row
          surah={surah}
          ayah={ayah}
          saved={marks.isSaved(surah, ayah)}
          noted={marks.isNoted(surah, ayah)}
          onSave={marks.save}
          onNote={onNote}
          onCopy={copy}
          onTafsir={onTafsir}
          reciting={reciting?.surah === surah && reciting.ayah === ayah ? reciting.phase : null}
          onRecite={recitation.onRecite}
        />
        {dua && dua.surah === surah && dua.from <= ayah && ayah <= dua.to ? (
          <DuaStory dua={dua} />
        ) : null}
        {atEnd && !inOrder && surah > 1 ? (
          <View className="flex-row justify-center">
            <Button
              variant="quiet"
              label={t('quranReader.prevSurah')}
              onPress={() => onSurah(surah - 1)}
              testID="prev-surah"
            />
          </View>
        ) : null}
        <View>
          <TanzilCredit />
          <MeaningCredit editions={editions} />
          {translit ? <TranslitCredit /> : null}
        </View>
      </ScrollView>
      <View
        className="flex-row gap-3 border-t border-border/70 px-4 pt-2"
        style={{ paddingBottom: insets.bottom + 8 }}
      >
        <View className="flex-1">
          <Button
            fill
            variant="secondary"
            label={t('quranReader.previous')}
            accessibilityLabel={t('quranReader.previousAyah')}
            disabled={ayah <= 1}
            onPress={onPrevious}
            testID="prev-ayah"
          />
        </View>
        <View className="flex-1">
          {atEnd ? (
            <Button
              fill
              label={t(surah < 114 ? 'quranReader.nextSurah' : 'quranReader.finish')}
              onPress={onNext}
              testID="next-ayah"
            />
          ) : (
            <Button
              fill
              label={t('quranReader.next')}
              accessibilityLabel={t('quranReader.nextAyah')}
              onPress={onNext}
              testID="next-ayah"
            />
          )}
        </View>
      </View>
    </View>
  );
}
