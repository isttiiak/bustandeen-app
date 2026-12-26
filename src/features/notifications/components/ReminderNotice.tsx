import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { refreshReminderPermissions } from '../store';

/** Runs a permission question, then reads what the phone allows now. */
export async function askPhone(question: () => Promise<void>): Promise<void> {
  try {
    await question();
  } catch (e) {
    console.error('Permission not asked', e instanceof Error ? e.name : 'unknown');
  }
  await refreshReminderPermissions();
}

/** What stands in the way of a reminder, and the way to change it. */
export function ReminderNotice({
  text,
  action,
  onPress,
  testID,
}: {
  text: string;
  action: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <View className="gap-2.5 rounded-control border border-border bg-surface/50 p-3">
      <Text variant="small" accessibilityLiveRegion="polite">
        {text}
      </Text>
      <Button label={action} variant="secondary" onPress={onPress} fill testID={testID} />
    </View>
  );
}
