import { Trans, useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { TANZIL_URL } from '@/content/quran/text';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** Tanzil's terms: name the source and link to it wherever the text is shown. */
export function TanzilCredit() {
  return (
    <PressableScale
      haptic={false}
      accessibilityRole="link"
      onPress={() => void Linking.openURL(TANZIL_URL).catch(() => undefined)}
      className="min-h-tap justify-center py-2"
      testID="tanzil-credit"
    >
      <TanzilLine />
    </PressableScale>
  );
}

function TanzilLine() {
  const { i18n } = useTranslation();
  return (
    <Text
      variant="caption"
      tone="muted"
      fullWidth
      script={i18n.language === 'bn' ? 'bangla' : 'latin'}
      className="text-center"
    >
      <Trans
        i18nKey="quranSettings.textSource"
        components={{ 1: <Text variant="caption" tone="gold" className="underline" /> }}
      />
    </Text>
  );
}
