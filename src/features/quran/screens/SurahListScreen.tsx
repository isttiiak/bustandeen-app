import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSurah, JUZ_STARTS, type AyahSpot, type Surah } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/fonts';
import { IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Inputs';
import { isArabic, Text } from '@/ui/Text';

import { TanzilCredit } from '../components/TanzilCredit';
import { surahName } from '../logic/names';
import { searchSurahs } from '../logic/surahSearch';

/** A surah to open, at an āyah when one was chosen; without one the reader offers the place it was left at. */
/** `dua`: opened from this dua of the Quran (its id), whose story the reader then tells. */
export type OpenAt = { surah: number; ayah?: number; dua?: string };
export type OpenSpot = (at: OpenAt) => void;

/** Every surah, and every juz, of the Quran (web `pages/QuranBrowse.tsx`; the juz list is the app's own). */
export function SurahListScreen({
  onOpen,
  onBack,
  note,
}: {
  onOpen: OpenSpot;
  onBack: () => void;
  note?: string;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const lang = i18n.language as Lang;
  const [tab, setTab] = useState<'surah' | 'juz'>('surah');
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchSurahs(query), [query]);

  return (
    <Screen edges={['top', 'left', 'right']} testID="surah-list">
      <View className="gap-3 pb-3 pt-2">
        <View className="flex-row items-center gap-2">
          <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
          <Text variant="h1" className="flex-1">
            {t('home.quick.quran')}
          </Text>
        </View>
        {note ? (
          <Text variant="caption" tone="warm">
            {note}
          </Text>
        ) : null}
        <Segmented
          options={[
            { value: 'surah', label: t('app.quran.surahs') },
            { value: 'juz', label: t('app.quran.juzs') },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'surah' ? (
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('quranBrowse.searchPlaceholder')}
            accessibilityLabel={t('quranBrowse.searchAriaLabel')}
            placeholderTextColor={theme
              .color('ink')
              .replace('rgb(', 'rgba(')
              .replace(')', ', 0.6)')}
            selectionColor={theme.color('emerald')}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={{
              fontSize: 16,
              fontFamily: isArabic(query)
                ? fonts.arabic
                : lang === 'bn'
                  ? fonts.bangla
                  : fonts.body,
            }}
            className="min-h-tap rounded-control border border-border bg-surface/50 px-3 text-ink"
            testID="surah-search"
          />
        ) : null}
      </View>
      {tab === 'surah' ? (
        <FlatList
          data={found}
          keyExtractor={(s) => String(s.number)}
          renderItem={({ item }) => <SurahRow surah={item} lang={lang} onOpen={onOpen} />}
          initialNumToRender={10}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ gap: 8, paddingBottom: insets.bottom + 16 }}
          ListEmptyComponent={
            <Text tone="muted" fullWidth className="py-6 text-center">
              {t('quranBrowse.noMatch')}
            </Text>
          }
          ListFooterComponent={<TanzilCredit />}
        />
      ) : (
        <FlatList
          data={JUZ_STARTS}
          keyExtractor={(_, i) => String(i)}
          renderItem={({ item, index }) => (
            <JuzRow n={index + 1} start={item} lang={lang} onOpen={onOpen} />
          )}
          initialNumToRender={10}
          contentContainerStyle={{ gap: 8, paddingBottom: insets.bottom + 16 }}
          ListFooterComponent={<TanzilCredit />}
        />
      )}
    </Screen>
  );
}

const ROW =
  'min-h-tap flex-row items-center gap-3 rounded-card border border-border bg-deep px-4 py-3';

function NumberTile({ children }: { children: string }) {
  return (
    <View className="h-10 min-w-10 items-center justify-center rounded-control border border-emerald/30 bg-emerald/10 px-1">
      <Text tight variant="small" weight="bold" tone="emerald" tabular>
        {children}
      </Text>
    </View>
  );
}

function ArabicName({ children }: { children: string }) {
  return (
    <Text tone="gold" maxFontSizeMultiplier={1.5} style={{ fontSize: 22 }}>
      {children}
    </Text>
  );
}

function SurahRow({ surah, lang, onOpen }: { surah: Surah; lang: Lang; onOpen: OpenSpot }) {
  const { t } = useTranslation();
  const name = surahName(surah, lang);
  // No Bangla meaning until its source is decided (O27).
  const facts = [
    lang === 'bn' ? null : surah.meaning,
    t('app.quran.ayahCount', { n: digits(surah.ayahs, lang) }),
    t(`app.quran.${surah.place}`),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <PressableScale
      onPress={() => onOpen({ surah: surah.number })}
      accessibilityRole="button"
      accessibilityLabel={`${digits(surah.number, lang)}. ${name}, ${facts}`}
      testID={`surah-${surah.number}`}
      className={ROW}
    >
      <NumberTile>{digits(surah.number, lang)}</NumberTile>
      <View className="flex-1">
        <Text weight="bold">{name}</Text>
        <Text variant="small" tone="muted">
          {facts}
        </Text>
      </View>
      <ArabicName>{surah.arabic}</ArabicName>
    </PressableScale>
  );
}

function JuzRow({
  n,
  start,
  lang,
  onOpen,
}: {
  n: number;
  start: AyahSpot;
  lang: Lang;
  onOpen: OpenSpot;
}) {
  const { t } = useTranslation();
  const surah = getSurah(start.surah);
  if (!surah) return null;
  const title = t('app.quran.juzN', { n: digits(n, lang) });
  const at = t('app.quran.startsAt', {
    surah: surahName(surah, lang),
    n: digits(start.ayah, lang),
  });
  return (
    <PressableScale
      onPress={() => onOpen(start)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${at}`}
      testID={`juz-${n}`}
      className={ROW}
    >
      <NumberTile>{digits(n, lang)}</NumberTile>
      <View className="flex-1">
        <Text weight="bold">{title}</Text>
        <Text variant="small" tone="muted">
          {at}
        </Text>
      </View>
      <ArabicName>{surah.arabic}</ArabicName>
    </PressableScale>
  );
}
