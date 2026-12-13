import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import type { ZikrDisplay } from '../content';

/** The whole zikr (P5-03): full Arabic, transliteration and meaning, verbatim from the content file. */
export function FullTextSheet({
  visible,
  onClose,
  title,
  text,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  text: ZikrDisplay | null;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={t('app.closeSheet')}>
      {/* The gesture-handler ScrollView scrolls inside the draggable sheet (as ZikrListSheet). */}
      <ScrollView contentContainerStyle={{ paddingBottom: 8 }} testID="zikr-full-text">
        {text ? (
          <View className="gap-4">
            <Text
              variant="h2"
              weight="regular"
              className="text-center"
              style={{ writingDirection: 'rtl', lineHeight: 48, fontSize: 28 }}
              accessibilityLanguage="ar"
              testID="zikr-full-arabic"
            >
              {text.arabic}
            </Text>
            {text.transliteration ? (
              <Text
                tone="gold"
                className="self-stretch text-center"
                fullWidth
                testID="zikr-full-transliteration"
              >
                {text.transliteration}
              </Text>
            ) : null}
            <Text
              tone="muted"
              className="self-stretch text-center"
              fullWidth
              testID="zikr-full-meaning"
            >
              {text.meaning}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
