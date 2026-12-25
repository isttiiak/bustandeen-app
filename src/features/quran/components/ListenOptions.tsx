import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Option, Segmented, Switch } from '@/ui/Inputs';
import { Sheet } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import {
  RECITATION_SPEEDS,
  setListenCounts,
  setReciter,
  setSpeed,
  useListenPrefs,
} from '../listenPrefs';
import { RECITERS } from '../logic/reciters';

/** Who recites, how fast, and whether listening counts as āyāt (on the website, in Quran settings). */
export function ListenOptions({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { reciter, speed, counts } = useListenPrefs();
  return (
    <Sheet
      visible={visible}
      guarded
      onClose={onClose}
      title={t('app.quran.listenOptions')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView className="shrink grow-0" contentContainerClassName="gap-4 pb-2">
        <View className="gap-2">
          <Text variant="small" weight="semibold">
            {t('quranSettings.speedTitle')}
          </Text>
          <Segmented
            options={RECITATION_SPEEDS.map((s) => ({
              value: String(s),
              label: `${digits(s, lang)}×`,
            }))}
            value={String(speed)}
            onChange={(s) => setSpeed(Number(s))}
            testID="listen-speed"
          />
        </View>
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            <Text variant="small" weight="semibold">
              {t('quranSettings.listenTitle')}
            </Text>
            <Text variant="caption" tone="muted">
              {t('quranSettings.listenDesc')}
            </Text>
          </View>
          <Switch
            value={counts}
            onValueChange={setListenCounts}
            label={t('quranSettings.listenTitle')}
            testID="listen-counts"
          />
        </View>
        <View className="gap-2">
          <Text variant="small" weight="semibold">
            {t('quranAudioPlayer.reciterLabel')}
          </Text>
          {RECITERS.map((r) => (
            <Option
              key={r.id}
              label={r.name}
              selected={r.id === reciter}
              onPress={() => setReciter(r.id)}
              testID={`reciter-${r.id}`}
            />
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}
