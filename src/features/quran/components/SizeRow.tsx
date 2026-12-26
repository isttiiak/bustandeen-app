import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';

/** A text size, with a button to each side of it. */
export function SizeRow({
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
