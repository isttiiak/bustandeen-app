import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from '@/ui/Card';
import { Switch } from '@/ui/Inputs';
import { Text } from '@/ui/Text';

/** A choice of hers with what it does. */
export function SwitchCard({
  title,
  note,
  value,
  onChange,
  disabled,
  testID,
  children,
}: {
  title: string;
  note: string;
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  testID: string;
  children?: ReactNode;
}) {
  return (
    <Card className="gap-2 p-4">
      <View className="flex-row items-center gap-3">
        <Text variant="lead" display weight="bold" className="flex-1">
          {title}
        </Text>
        <Switch
          label={title}
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          testID={testID}
        />
      </View>
      <Text variant="small" tone="muted" fullWidth>
        {note}
      </Text>
      {children}
    </Card>
  );
}
