import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, useWindowDimensions, View } from 'react-native';

import { getSurah, loadSurah, type AyahSpot } from '@/content/quran/text';
import { ArabicText } from '@/features/quran/components/ArabicText';
import { AyahMeaning } from '@/features/quran/components/AyahMeaning';
import { useKeyboardHeight } from '@/features/quran/hooks/useKeyboardHeight';
import { nameOf } from '@/features/quran/logic/names';
import { onScreen } from '@/features/quran/logic/readerText';
import { latinDigits, searchSurahs } from '@/features/quran/logic/surahSearch';
import { useEditions } from '@/features/quran/store';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/Layout';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

/**
 * An āyah is read before it goes into the list (web `HifzLearnModal`), either the next one or one picked here first. One sheet
 * for both steps.
 */
export function LearnSheet({
  next,
  onClose,
  onConfirm,
}: {
  /** The āyah to read; null to pick one. */
  next: AyahSpot | null;
  onClose: () => void;
  onConfirm: (spot: AyahSpot, how: 'next' | 'manual') => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<AyahSpot | null>(null);
  const spot = next ?? picked;
  return (
    <Sheet
      visible
      guarded
      onClose={onClose}
      title={t(spot ? 'hifz.readFirstTitle' : 'hifz.pickDifferent')}
      closeLabel={t('app.closeSheet')}
    >
      {spot ? (
        <Read
          spot={spot}
          onClose={onClose}
          onConfirm={() => onConfirm(spot, next ? 'next' : 'manual')}
        />
      ) : (
        <Pick onPick={setPicked} />
      )}
    </Sheet>
  );
}

function Read({
  spot: { surah, ayah },
  onClose,
  onConfirm,
}: {
  spot: AyahSpot;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { height } = useWindowDimensions();
  const editions = useEditions();
  /** A double tap adds once. */
  const done = useRef(false);
  return (
    <View className="shrink gap-3" testID="hifz-read">
      <Text variant="small" tone="muted">
        {`${nameOf(surah, lang)} · ${t('hifz.ayahNo', { n: digits(ayah, lang) })}`}
      </Text>
      <ScrollView
        className="grow-0 rounded-control border border-border bg-surface/50"
        contentContainerClassName="p-4"
        style={{ maxHeight: height * 0.45 }}
      >
        <ArabicText size={28}>{onScreen(loadSurah(surah).ayahs[ayah - 1] ?? '')}</ArabicText>
        <View className="mt-3 border-t border-border pt-3">
          <AyahMeaning named surah={surah} ayah={ayah} editions={editions} size={14} />
        </View>
      </ScrollView>
      <Button
        fill
        label={t('hifz.confirmMemorise')}
        onPress={() => {
          if (done.current) return;
          done.current = true;
          onConfirm();
        }}
        testID="hifz-confirm"
      />
      <Button fill variant="secondary" label={t('hifz.notYet')} onPress={onClose} />
    </View>
  );
}

/** Any surah, then the āyah's number (the web has a menu and a number field). */
function Pick({ onPick }: { onPick: (spot: AyahSpot) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [query, setQuery] = useState('');
  const [surah, setSurah] = useState<number | null>(null);
  const [draft, setDraft] = useState('');

  if (surah === null) {
    return (
      <View className="shrink gap-3" style={{ paddingBottom: keyboard }}>
        <TextField
          label={t('hifz.surah')}
          value={query}
          onChangeText={setQuery}
          placeholder={t('quranBrowse.searchPlaceholder')}
          testID="hifz-search"
        />
        <FlatList
          data={searchSurahs(query)}
          keyExtractor={(s) => String(s.number)}
          renderItem={({ item }) => (
            <ListItem
              title={`${digits(item.number, lang)}. ${nameOf(item.number, lang)}`}
              onPress={() => setSurah(item.number)}
              testID={`hifz-surah-${item.number}`}
            />
          )}
          style={{ height: height * (keyboard ? 0.25 : 0.5) }}
          className="grow-0"
          contentContainerClassName="gap-2"
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
        />
      </View>
    );
  }
  const total = getSurah(surah)?.ayahs ?? 0;
  const ayah = Number(latinDigits(draft.trim()));
  const valid = Number.isInteger(ayah) && ayah >= 1 && ayah <= total;
  const go = () => {
    if (valid) onPick({ surah, ayah });
  };
  return (
    <View className="gap-3" style={{ paddingBottom: keyboard }}>
      <ListItem
        title={`${digits(surah, lang)}. ${nameOf(surah, lang)}`}
        onPress={() => setSurah(null)}
        testID="hifz-surah-change"
      />
      <TextField
        label={t('hifz.ayah')}
        value={draft}
        onChangeText={setDraft}
        keyboardType="number-pad"
        maxLength={3}
        placeholder={t('app.quran.ayahRange', { total: digits(total, lang) })}
        error={
          draft && !valid ? t('app.quran.ayahRange', { total: digits(total, lang) }) : undefined
        }
        onSubmitEditing={go}
        testID="hifz-ayah"
      />
      <Button fill label={t('hifz.add')} disabled={!valid} onPress={go} testID="hifz-pick" />
    </View>
  );
}
