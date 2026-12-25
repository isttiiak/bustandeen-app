import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, useWindowDimensions, View } from 'react-native';

import type { Surah } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Option } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { surahName } from '../logic/names';
import { searchSurahs } from '../logic/surahSearch';

/** Which surah to listen to. Mounted while open, so each time it starts with the whole list. */
export function SurahPicker({
  surah,
  onPick,
  onClose,
}: {
  surah: number;
  onPick: (surah: number) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchSurahs(query), [query]);
  const row = (s: Surah) => (
    <Option
      label={`${digits(s.number, lang)}. ${surahName(s, lang)}`}
      description={[
        // No Bangla meaning until its source is decided (O27).
        lang === 'bn' ? null : s.meaning,
        t('app.quran.ayahCount', { n: digits(s.ayahs, lang) }),
      ]
        .filter(Boolean)
        .join(' · ')}
      selected={s.number === surah}
      onPress={() => onPick(s.number)}
      testID={`listen-surah-${s.number}`}
    />
  );
  return (
    <Sheet
      visible
      guarded
      onClose={onClose}
      title={t('quranAudioPlayer.surahLabel')}
      closeLabel={t('app.closeSheet')}
    >
      <View className="gap-3" style={{ height: height * 0.7, paddingBottom: keyboard }}>
        <TextField
          label={t('quranBrowse.searchAriaLabel')}
          placeholder={t('quranBrowse.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          testID="listen-search"
        />
        <FlatList
          data={found}
          keyExtractor={(s) => String(s.number)}
          renderItem={({ item }) => row(item)}
          initialNumToRender={10}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ gap: 8 }}
          ListEmptyComponent={
            <Text tone="muted" fullWidth className="py-6 text-center">
              {t('quranBrowse.noMatch')}
            </Text>
          }
        />
      </View>
    </Sheet>
  );
}
