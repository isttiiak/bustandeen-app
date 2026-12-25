import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { editionUrl, getEdition, type EditionKey } from '@/content/quran/translations';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** QuranEnc's terms: the publisher, the source and the version of each translation shown, with its page. */
export function MeaningCredit({ editions }: { editions: readonly EditionKey[] }) {
  const { t } = useTranslation();
  return editions.map((key) => {
    const { title, version } = getEdition(key);
    return (
      <PressableScale
        key={key}
        haptic={false}
        accessibilityRole="link"
        onPress={() => void Linking.openURL(editionUrl(key)).catch(() => undefined)}
        className="min-h-tap justify-center py-2"
        testID={`credit-${key}`}
      >
        <Text variant="caption" tone="muted" fullWidth className="text-center">
          {t('app.quran.meaningSource', { title, version })}
        </Text>
      </PressableScale>
    );
  });
}
