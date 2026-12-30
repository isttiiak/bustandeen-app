import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { IconButton } from './Button';
import { Text } from './Text';

/** The way back and the page's name. */
export function PageHead({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2">
      <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
      <Text
        variant="title"
        display
        weight="bold"
        fullWidth
        className="flex-1"
        accessibilityRole="header"
      >
        {title}
      </Text>
    </View>
  );
}
