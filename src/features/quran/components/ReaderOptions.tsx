import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { EDITIONS } from '@/content/quran/translations';
import { useLang } from '@/features/settings/langStore';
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
  setTranslit,
  setTranslitSize,
  TRANSLIT_OFFERED,
  TRANSLIT_SIZE,
  useReaderPrefs,
  useTranslitPrefs,
} from '../store';
import { setAutoNext, setAutoPlay, setAyahReciter, useRecitePrefs } from '../listenPrefs';
import { MeaningCredit } from './MeaningCredit';
import { ReciterChoice, SpeedChoice, SwitchRow } from './ReciteChoices';
import { SizeRow } from './SizeRow';
import { TanzilCredit } from './TanzilCredit';
import { TranslitCredit } from './Transliteration';

/** How to read: the view, the sizes and the translations. */
export function ReaderOptions({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { view, size, meaningSize, editions } = useReaderPrefs();
  const { reciter, autoPlay, autoNext } = useRecitePrefs();
  const [first, second] = editions;
  const translit = useTranslitPrefs();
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
        <SizeRow
          label={t('app.quran.textSize')}
          value={size}
          range={ARABIC_SIZE}
          onChange={setArabicSize}
          id="text"
        />
        {view === 'page' ? null : (
          <>
            <SizeRow
              label={t('app.quran.meaningSize')}
              value={meaningSize}
              range={MEANING_SIZE}
              onChange={setMeaningSize}
              id="meaning"
            />
            {TRANSLIT_OFFERED ? (
              <SwitchRow
                title={t('app.quranTexts.translit.title')}
                detail={t('app.quranTexts.translit.desc')}
                value={translit.on}
                onChange={setTranslit}
                testID="translit"
              />
            ) : null}
            {translit.on ? (
              <SizeRow
                label={t('app.quranTexts.translit.size')}
                value={translit.size}
                range={TRANSLIT_SIZE}
                onChange={setTranslitSize}
                id="translit"
              />
            ) : null}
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
                  label={e.label[lang]}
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
                  label={e.label[lang]}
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
          detail={t('app.quran.autoPlayDesc')}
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
          {view !== 'page' && translit.on ? <TranslitCredit /> : null}
        </View>
      </ScrollView>
    </Sheet>
  );
}
