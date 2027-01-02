import { Trans, useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { translateReference } from '@/lib/reference';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

const SOURCES = [
  { cite: 'Bukhārī 579', url: 'https://sunnah.com/bukhari:579' },
  { cite: 'Muslim 622', url: 'https://sunnah.com/muslim:622' },
];

/** In the forbidden minutes before sunset: today's ʿAṣr is the exception (Sahih al-Bukhari 579), and is not to be left
 *  this late without a need (Sahih Muslim 622). Shown only while those minutes run (website `AsrStillOpenNote.tsx`). */
export function AsrStillOpenText({ hero }: { hero?: boolean }) {
  return (
    <Text variant={hero ? 'caption' : 'small'} tone={hero ? 'hero' : 'ink'} weight="semibold">
      <Trans i18nKey="prayerTimes.asrStillOpen" components={{ 1: <></>, 2: <></> }} />
    </Text>
  );
}

/** The text with its two sources to open. */
export function AsrStillOpenNote() {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <View testID="asr-still-open">
      <AsrStillOpenText />
      <View className="flex-row flex-wrap gap-x-4">
        {SOURCES.map((s) => (
          <PressableScale
            key={s.url}
            onPress={() => void Linking.openURL(s.url)}
            accessibilityRole="link"
            accessibilityLabel={`${t('prayerTimes.viewOnSunnah')}: ${translateReference(s.cite, lang)}`}
            className="min-h-tap flex-row items-center gap-1"
          >
            <Icon name="book" size={14} color="gold" />
            <Text variant="caption" tone="gold" className="underline">
              {translateReference(s.cite, lang)}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}
