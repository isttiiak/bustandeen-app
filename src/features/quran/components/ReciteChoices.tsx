import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Option, Segmented, Switch } from '@/ui/Inputs';
import { Text } from '@/ui/Text';

import { RECITATION_SPEEDS, setSpeed, useListenPrefs } from '../listenPrefs';
import { RECITERS, type ReciterId } from '../logic/reciters';

// The choices the reader and Listen have in common.

/** One speed, for the reader and Listen. */
export function SpeedChoice() {
  const { t, i18n } = useTranslation();
  const { speed } = useListenPrefs();
  return (
    <View className="gap-2">
      <Text variant="small" weight="semibold">
        {t('quranSettings.speedTitle')}
      </Text>
      <Segmented
        options={RECITATION_SPEEDS.map((s) => ({
          value: String(s),
          label: `${digits(s, i18n.language as Lang)}×`,
        }))}
        value={String(speed)}
        onChange={(s) => setSpeed(Number(s))}
        testID="listen-speed"
      />
    </View>
  );
}

export function ReciterChoice({
  label,
  value,
  onChange,
}: {
  label: string;
  value: ReciterId;
  onChange: (id: ReciterId) => void;
}) {
  return (
    <View className="gap-2">
      <Text variant="small" weight="semibold">
        {label}
      </Text>
      {RECITERS.map((r) => (
        <Option
          key={r.id}
          label={r.name}
          selected={r.id === value}
          onPress={() => onChange(r.id)}
          testID={`reciter-${r.id}`}
        />
      ))}
    </View>
  );
}

export function SwitchRow({
  title,
  detail,
  value,
  onChange,
  testID,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (on: boolean) => void;
  testID: string;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1">
        <Text variant="small" weight="semibold">
          {title}
        </Text>
        <Text variant="caption" tone="muted">
          {detail}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} label={title} testID={testID} />
    </View>
  );
}
