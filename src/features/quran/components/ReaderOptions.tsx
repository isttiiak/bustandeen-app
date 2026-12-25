import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { EDITIONS } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Option, Segmented } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { withFirst, withSecond } from '../logic/editions';
import {
  ARABIC_SIZE,
  MEANING_SIZE,
  READER_VIEWS,
  setArabicSize,
  setEditions,
  setMeaningSize,
  setReaderView,
  useReaderPrefs,
} from '../store';
import { setAutoNext, setAutoPlay, setAyahReciter, useRecitePrefs } from '../listenPrefs';
import { MeaningCredit } from './MeaningCredit';
import { ReciterChoice, SpeedChoice, SwitchRow } from './ReciteChoices';
import { TanzilCredit } from './TanzilCredit';

/** How to read: the view, the sizes and the translations. */
export function ReaderOptions({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { view, size, meaningSize, editions } = useReaderPrefs();
  const { reciter, autoPlay, autoNext } = useRecitePrefs();
  const [first, second] = editions;
  return (
    <Sheet
      visible={visible}
      // Only its top drags, so that the rest scrolls.
      guarded
      onClose={onClose}
      title={t('app.quran.textOptions')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView className="shrink grow-0" contentContainerClassName="gap-4 pb-2">
        <View className="gap-2">
          <Text variant="small" weight="semibold">
            {t('quranReader.viewTitle')}
          </Text>
          <Segmented
            options={READER_VIEWS.map((v) => ({ value: v, label: t(`quranReader.view.${v}`) }))}
            value={view}
            onChange={setReaderView}
          />
        </View>
        <Size
          label={t('app.quran.textSize')}
          value={size}
          range={ARABIC_SIZE}
          onChange={setArabicSize}
          id="text"
        />
        {view === 'page' ? null : (
          <>
            <Size
              label={t('app.quran.meaningSize')}
              value={meaningSize}
              range={MEANING_SIZE}
              onChange={setMeaningSize}
              id="meaning"
            />
            <View className="gap-2">
              <Text variant="small" weight="semibold">
                {`${t('quranSettings.translationsLabel')} ${t('quranSettings.translationsHint')}`}
              </Text>
              <Text variant="caption" tone="muted">
                {t('quranSettings.primary')}
              </Text>
              {EDITIONS.map((e) => (
                <Option
                  key={e.key}
                  label={e.label}
                  selected={e.key === first}
                  onPress={() => setEditions(withFirst(editions, e.key))}
                  testID={`first-${e.key}`}
                />
              ))}
              <Text variant="caption" tone="muted">
                {t('quranSettings.secondary')}
              </Text>
              <Option
                label={t('quranSettings.noneTranslation')}
                selected={!second}
                onPress={() => setEditions(withSecond(editions, null))}
                testID="second-none"
              />
              {EDITIONS.filter((e) => e.key !== first).map((e) => (
                <Option
                  key={e.key}
                  label={e.label}
                  selected={e.key === second}
                  onPress={() => setEditions(withSecond(editions, e.key))}
                  testID={`second-${e.key}`}
                />
              ))}
            </View>
          </>
        )}
        <SwitchRow
          title={t('quranSettings.autoPlayTitle')}
          detail={t('quranSettings.autoPlayDesc')}
          value={autoPlay}
          onChange={setAutoPlay}
          testID="auto-play"
        />
        {autoPlay ? (
          <SwitchRow
            title={t('quranSettings.autoNextTitle')}
            detail={t('app.quran.autoNextDesc')}
            value={autoNext}
            onChange={setAutoNext}
            testID="auto-next"
          />
        ) : null}
        <SpeedChoice />
        <View className="gap-2">
          <ReciterChoice
            label={t('quranSettings.ayahReciterLabel')}
            value={reciter}
            onChange={setAyahReciter}
          />
          <Text variant="caption" tone="muted">
            {t('app.quran.listenCredit')}
          </Text>
        </View>
        {/* Page flows on without an end, so the source is named here too. */}
        <View>
          <TanzilCredit />
          {view === 'page' ? null : <MeaningCredit editions={editions} />}
        </View>
      </ScrollView>
    </Sheet>
  );
}

function Size({
  label,
  value,
  range: { min, max, step },
  onChange,
  id,
}: {
  label: string;
  value: number;
  range: { min: number; max: number; step: number };
  onChange: (px: number) => void;
  id: string;
}) {
  const { t, i18n } = useTranslation();
  return (
    <View className="flex-row items-center gap-3">
      <Text variant="small" weight="semibold" className="flex-1">
        {label}
      </Text>
      <IconButton
        icon="minus"
        label={`${label}, ${t('app.quran.smaller')}`}
        disabled={value <= min}
        onPress={() => onChange(value - step)}
        testID={`${id}-smaller`}
      />
      <Text weight="bold" tabular accessibilityLiveRegion="polite" testID={`${id}-size`}>
        {digits(value, i18n.language as Lang)}
      </Text>
      <IconButton
        icon="plus"
        label={`${label}, ${t('app.quran.larger')}`}
        disabled={value >= max}
        onPress={() => onChange(value + step)}
        testID={`${id}-larger`}
      />
    </View>
  );
}
