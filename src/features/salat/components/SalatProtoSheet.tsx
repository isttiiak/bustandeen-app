import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Option, Switch } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { SAMPLE_DAYS, setSalatProto, useSalatProto, type SampleDay } from '../proto';

const DAY_LABEL: Record<SampleDay, string> = {
  today: 'salatTracker.protoToday',
  past: 'salatTracker.protoPast',
  friday: 'salatTracker.protoFriday',
  rayhanah: 'salatTracker.protoRayhanah',
};

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View className="min-h-[48px] flex-row items-center gap-3">
      <Text className="flex-1">{label}</Text>
      <Switch value={value} onValueChange={onChange} label={label} />
    </View>
  );
}

/** Dev builds only: switch between the sample days and states of the prototype (task P4-05). */
export function SalatProtoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const proto = useSalatProto();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('salatTracker.protoTitle')}
      closeLabel={t('app.closeSheet')}
    >
      <View className="gap-2">
        <Text variant="small" tone="muted" weight="semibold">
          {t('salatTracker.protoDay')}
        </Text>
        {SAMPLE_DAYS.map((d) => (
          <Option
            key={d}
            label={t(DAY_LABEL[d])}
            selected={proto.day === d}
            onPress={() => setSalatProto({ day: d, open: null })}
          />
        ))}
        <Toggle
          label={t('salatTracker.kazaCountingLabel')}
          value={proto.counting}
          onChange={(v) => setSalatProto({ counting: v })}
        />
        <Toggle
          label={t('salatTracker.protoOffline')}
          value={proto.offline}
          onChange={(v) => setSalatProto({ offline: v })}
        />
        <Toggle
          label={t('salatTracker.protoGuest')}
          value={proto.guest}
          onChange={(v) => setSalatProto({ guest: v })}
        />
      </View>
    </Sheet>
  );
}
