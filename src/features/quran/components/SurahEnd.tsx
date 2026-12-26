import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { EditionKey } from '@/content/quran/translations';
import type { Lang } from '@/lib/i18n';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { nameOf } from '../logic/names';
import { MeaningCredit } from './MeaningCredit';
import { TanzilCredit } from './TanzilCredit';
import { TranslitCredit } from './Transliteration';

/** The end of what is laid out (web `SurahEnd`): in List, on to the next surah or the one before; Page, which flows on by
 *  itself, ends only with the Quran. */
export function SurahEnd({
  surah,
  alone,
  inOrder = false,
  whole,
  editions,
  translit = false,
  onSurah,
  onFinish,
}: {
  surah: number;
  /** One surah on the page (List). */
  alone: boolean;
  /** The khatam goes forward only. */
  inOrder?: boolean;
  /** Every āyah of it was counted in this reading. */
  whole: boolean;
  /** The translations shown above. */
  editions: readonly EditionKey[];
  /** With the transliteration above. */
  translit?: boolean;
  onSurah: (surah: number) => void;
  onFinish: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const go = (n: number, id: string, text: string, primary: boolean) => (
    <View className="flex-1 gap-1">
      <Text variant="caption" tone="muted" fullWidth className="text-center">
        {text}
      </Text>
      <Button
        fill
        variant={primary ? 'primary' : 'secondary'}
        label={nameOf(n, lang)}
        accessibilityLabel={`${nameOf(n, lang)}, ${text}`}
        onPress={() => onSurah(n)}
        testID={id}
      />
    </View>
  );
  return (
    <View className="mx-5 mb-4 mt-6 gap-4 border-t border-border pt-5">
      {whole ? (
        <View className="flex-row items-center justify-center gap-2" testID="surah-read">
          <Icon name="check" size={18} color="emerald" />
          <Text variant="small" weight="bold" tone="emerald" className="shrink">
            {t('quranReader.surahRead', { name: nameOf(surah, lang) })}
          </Text>
        </View>
      ) : null}
      <View className="flex-row items-end gap-3">
        {alone && !inOrder && surah > 1
          ? go(surah - 1, 'prev-surah', t('quranReader.prevSurah'), false)
          : null}
        {surah < 114 ? (
          go(surah + 1, 'next-surah', t('quranReader.nextSurah'), true)
        ) : (
          <View className="flex-1">
            <Button fill label={t('quranReader.finish')} onPress={onFinish} testID="finish" />
          </View>
        )}
      </View>
      <View>
        <TanzilCredit />
        <MeaningCredit editions={editions} />
        {translit ? <TranslitCredit /> : null}
      </View>
    </View>
  );
}
