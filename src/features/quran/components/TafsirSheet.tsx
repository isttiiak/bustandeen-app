import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Linking, ScrollView, useWindowDimensions, View } from 'react-native';

import type { AyahSpot } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, IconButton } from '@/ui/Button';
import { Skeleton } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { Option } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { Tafsir, TafsirEdition } from '../api/texts';
import { useTafsir } from '../hooks/useTexts';
import { nameOf } from '../logic/names';
import type { ReadingCount } from '../logic/readingCount';
import { tafsirPieces, type Piece } from '../logic/tafsirPieces';
import { setTafsirEdition, setTafsirSize, TAFSIR_SIZE, useTafsirPrefs } from '../store';

/**
 * The tafsir of one āyah over the reader (web `TafsirSheet`, `TafsirPanel`). The edition, its author and its source stay in
 * sight above the text. Mount it only while it is open. The text is never kept on the phone.
 */
export function TafsirSheet({
  spot,
  time,
  onClose,
}: {
  spot: AyahSpot;
  /** Reading it is time with the Quran. */
  time: Pick<ReadingCount, 'study' | 'touch'>;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { height } = useWindowDimensions();
  const { size } = useTafsirPrefs();
  const [choosing, setChoosing] = useState(false);
  const { editions, edition, tafsir, problem, retry } = useTafsir(spot);
  const { surah, ayah } = spot;
  const shown = tafsir?.available ? edition?.id : undefined;
  const chars = tafsir?.text.length ?? 0;
  useEffect(() => {
    time.study({ surah, ayah, ...(shown && { text: { edition: shown, chars } }) });
    return () => time.study(null);
  }, [time, surah, ayah, shown, chars]);
  return (
    <Sheet
      visible
      // Only its top drags, so that the text scrolls.
      guarded
      onClose={onClose}
      title={`${t('app.quranTexts.tafsir.title')} · ${nameOf(spot.surah, lang)} ${digits(spot.ayah, lang)}`}
      closeLabel={t('app.closeSheet')}
    >
      {/* As tall as a sheet can be, so that it does not jump when the text arrives. */}
      <View className="shrink" style={{ height }} onTouchStart={time.touch} testID="tafsir-sheet">
        <View className="flex-row items-center gap-1">
          <PressableScale
            haptic="select"
            containerClassName="flex-1"
            className="min-h-tap flex-row items-center gap-2 rounded-control border border-border bg-surface/50 px-3 py-2"
            disabled={!edition}
            onPress={() => setChoosing(!choosing)}
            accessibilityRole="button"
            accessibilityLabel={`${edition?.name ?? ''}, ${t('app.quranTexts.tafsir.edition')}`}
            accessibilityState={{ expanded: choosing }}
            testID="tafsir-edition"
          >
            <Text weight="semibold" className="flex-1">
              {edition?.name ?? t('app.quranTexts.tafsir.edition')}
            </Text>
            <Icon name={choosing ? 'chevron-up' : 'chevron-down'} size={16} />
          </PressableScale>
          <IconButton
            plain
            icon="minus"
            label={`${t('app.quranTexts.tafsir.size')}, ${t('app.quran.smaller')}`}
            disabled={size <= TAFSIR_SIZE.min}
            onPress={() => setTafsirSize(size - TAFSIR_SIZE.step)}
            testID="tafsir-smaller"
          />
          <IconButton
            plain
            icon="plus"
            label={`${t('app.quranTexts.tafsir.size')}, ${t('app.quran.larger')}`}
            disabled={size >= TAFSIR_SIZE.max}
            onPress={() => setTafsirSize(size + TAFSIR_SIZE.step)}
            testID="tafsir-larger"
          />
        </View>
        {choosing ? (
          <Editions
            editions={editions}
            chosen={edition?.id}
            onChoose={(id) => {
              setTafsirEdition(id);
              setChoosing(false);
            }}
          />
        ) : (
          <>
            {edition ? (
              <Source
                edition={edition}
                url={tafsir?.url ?? `https://quran.com/${spot.surah}:${spot.ayah}`}
              />
            ) : null}
            {tafsir && edition ? (
              tafsir.available ? (
                // Another text starts at its top.
                <Words
                  key={edition.id}
                  tafsir={tafsir}
                  bangla={edition.language === 'bn'}
                  size={size}
                  onMove={time.touch}
                />
              ) : (
                <Text tone="muted" className="py-4" testID="tafsir-none">
                  {t('app.quranTexts.tafsir.none')}
                </Text>
              )
            ) : problem ? (
              <View className="gap-3 py-4" testID="tafsir-problem">
                <Text tone="muted" accessibilityRole="alert" accessibilityLiveRegion="polite">
                  {t(`app.quranTexts.tafsir.${problem}`)}
                </Text>
                <Button
                  variant="secondary"
                  icon="refresh"
                  label={t('app.quranTexts.tafsir.again')}
                  onPress={retry}
                  testID="tafsir-again"
                />
              </View>
            ) : (
              <View
                className="gap-3 py-4"
                accessible
                accessibilityLabel={t('app.quranTexts.tafsir.loading')}
                testID="tafsir-loading"
              >
                {(['100%', '94%', '97%', '60%'] as const).map((w) => (
                  <Skeleton key={w} width={w} />
                ))}
              </View>
            )}
          </>
        )}
      </View>
    </Sheet>
  );
}

/** Whose text it is, and the same text on quran.com. */
function Source({ edition, url }: { edition: TafsirEdition; url: string }) {
  const { t } = useTranslation();
  const line = t('app.quranTexts.tafsir.source', { author: edition.author });
  return (
    <PressableScale
      haptic={false}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      accessibilityRole="link"
      accessibilityLabel={line}
      className="min-h-tap flex-row items-center gap-1.5 border-b border-border/60 py-2"
      testID="tafsir-source"
    >
      <Text variant="caption" tone="gold" weight="semibold" className="shrink">
        {line}
      </Text>
      <Icon name="external" size={14} color="gold" />
    </PressableScale>
  );
}

function Editions({
  editions,
  chosen,
  onChoose,
}: {
  editions: readonly TafsirEdition[];
  chosen: number | undefined;
  onChoose: (id: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <ScrollView className="shrink" contentContainerClassName="gap-2 py-3" testID="tafsir-editions">
      {(['en', 'bn'] as const).map((language) => {
        const some = editions.filter((e) => e.language === language);
        return some.length ? (
          <View key={language} className="gap-2 pb-2">
            <Text variant="small" weight="semibold" tone="muted">
              {t(`app.quranTexts.tafsir.${language === 'en' ? 'english' : 'bangla'}`)}
            </Text>
            {some.map((e) => (
              <Option
                key={e.id}
                label={e.name}
                description={e.author}
                selected={e.id === chosen}
                onPress={() => onChoose(e.id)}
                testID={`tafsir-edition-${e.id}`}
              />
            ))}
          </View>
        ) : null;
      })}
    </ScrollView>
  );
}

function Words({
  tafsir,
  bangla,
  size,
  onMove,
}: {
  tafsir: Tafsir;
  bangla: boolean;
  size: number;
  onMove: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const { text, headings, covers, cut } = tafsir;
  const pieces = useMemo(() => tafsirPieces(text, headings), [text, headings]);
  const color = theme.color('reader-soft');
  const line = Math.round(size * (bangla ? 1.9 : 1.7));
  const renderItem = ({ item }: { item: Piece }) => (
    <Text
      fullWidth
      script={bangla ? 'bangla' : 'latin'}
      weight={item.heading ? 'bold' : 'regular'}
      accessibilityRole={item.heading ? 'header' : undefined}
      accessibilityLanguage={bangla ? 'bn' : 'en'}
      style={{ color, fontSize: size, lineHeight: line, marginTop: item.starts ? size * 0.8 : 0 }}
    >
      {item.text}
    </Text>
  );
  return (
    <FlatList
      className="shrink"
      data={pieces}
      keyExtractor={(p) => p.key}
      renderItem={renderItem}
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={7}
      onScroll={onMove}
      scrollEventThrottle={500}
      ListHeaderComponent={
        covers.to > covers.from || cut ? (
          <View className="gap-1 pt-3">
            {covers.to > covers.from ? (
              <Text variant="small" tone="muted" testID="tafsir-covers">
                {t('app.quranTexts.tafsir.covers', {
                  from: digits(covers.from, lang),
                  to: digits(covers.to, lang),
                })}
              </Text>
            ) : null}
            {cut ? (
              <Text variant="small" tone="warm">
                {t('app.quranTexts.tafsir.cut')}
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
      contentContainerClassName="pb-6"
      testID="tafsir-text"
    />
  );
}
