import { View } from 'react-native';

import { pickedBox, PickedMark, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** One answer of a question that has none chosen yet: a ring that fills. */
export function Choice({
  title,
  detail,
  on,
  onPress,
  testID,
}: {
  title: string;
  detail: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const pickedShadow = usePickedShadow();
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on, checked: on }}
      accessibilityLabel={`${title}, ${detail}`}
      testID={testID}
      className={`min-h-tap flex-row items-center gap-3 rounded-control px-3 py-2.5 ${pickedBox(on)}`}
      shadow={pickedShadow(on)}
    >
      <PickedMark on={on} />
      <View className="flex-1">
        <Text weight="bold">{title}</Text>
        <Text variant="small" tone="muted" fullWidth>
          {detail}
        </Text>
      </View>
    </PressableScale>
  );
}
