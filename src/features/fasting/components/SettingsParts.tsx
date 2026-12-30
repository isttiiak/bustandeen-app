import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api';
import { banglaFont } from '@/theme/fonts';
import { IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { TextBox } from '@/ui/TextBox';

import { MAX_QADA } from '../logic/page';

/** A number of fasts: typed, or one more and one fewer. */
export function CountInput({
  label,
  typed,
  onTyped,
  value,
  onStep,
  min = 0,
  testID,
}: {
  label: string;
  typed: string;
  onTyped: (raw: string) => void;
  /** Null when what is typed is not a number. */
  value: number | null;
  onStep: (by: 1 | -1) => void;
  min?: number;
  testID: string;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <View className="flex-row items-center gap-3">
      <IconButton
        icon="minus"
        label={t('fasting.fewer')}
        disabled={(value ?? 0) <= min}
        onPress={() => onStep(-1)}
        testID={`${testID}-fewer`}
      />
      <TextBox
        value={typed}
        onChangeText={onTyped}
        keyboardType="number-pad"
        maxLength={5}
        selectTextOnFocus
        accessibilityLabel={label}
        containerClassName="flex-1"
        className="min-h-tap px-3 text-center text-ink"
        style={{ fontSize: 18, ...banglaFont(lang) }}
        testID={`${testID}-input`}
      />
      <IconButton
        icon="plus"
        label={t('fasting.more')}
        disabled={(value ?? 0) >= MAX_QADA}
        onPress={() => onStep(1)}
        testID={`${testID}-more`}
      />
    </View>
  );
}

/** Why a setting was not saved; nothing without an error. */
export function SaveError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error) return null;
  const offline =
    error instanceof ApiError && (error.kind === 'network' || error.kind === 'timeout');
  return (
    <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
      {t(offline ? 'salatTracker.needsConnection' : 'fasting.toast.profileFail')}
    </Text>
  );
}
