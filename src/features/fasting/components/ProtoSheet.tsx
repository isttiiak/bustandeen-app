import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { Chip, Switch } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { RAMADAN_SCENES, ramadanScene, setFastProto, useFastProto } from '../proto';

/** Dev builds only: every state of the Ramadan prototype (task P7-05). The state names are for the review, not app copy. */
export function FastProtoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const p = useFastProto();
  const toggles = [
    ['guest', 'proto.fastGuest'],
    ['noPlace', 'proto.fastNoPlace'],
    ['discreet', 'proto.fastDiscreet'],
    ['homeCard', 'proto.fastHomeCard'],
  ] as const;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('proto.fastTitle')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView contentContainerStyle={{ gap: 12 }}>
        <Text variant="small" tone="muted" weight="semibold">
          {t('proto.fastState')}
        </Text>
        <View className="flex-row flex-wrap gap-x-2 gap-y-4 py-2">
          {RAMADAN_SCENES.map((s) => (
            <Chip
              key={s}
              label={s}
              selected={p.ramadan === s}
              onPress={() => setFastProto(ramadanScene(s))}
            />
          ))}
        </View>
        {toggles.map(([key, label]) => (
          <View key={key} className="min-h-tap flex-row items-center gap-3">
            <Text className="flex-1">{t(label)}</Text>
            <Switch
              value={p[key]}
              onValueChange={(v) => setFastProto({ [key]: v })}
              label={t(label)}
            />
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}
