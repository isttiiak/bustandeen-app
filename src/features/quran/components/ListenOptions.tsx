import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Sheet } from '@/ui/Overlays';

import { setListenCounts, setReciter, useListenPrefs } from '../listenPrefs';
import { ReciterChoice, SpeedChoice, SwitchRow } from './ReciteChoices';

/** Who recites, how fast, and whether listening counts as āyāt (on the website, in Quran settings). */
export function ListenOptions({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { reciter, counts } = useListenPrefs();
  return (
    <Sheet
      visible={visible}
      guarded
      onClose={onClose}
      title={t('app.quran.listenOptions')}
      closeLabel={t('app.closeSheet')}
    >
      <ScrollView className="shrink grow-0" contentContainerClassName="gap-4 pb-2">
        <SpeedChoice />
        <SwitchRow
          title={t('quranSettings.listenTitle')}
          detail={t('quranSettings.listenDesc')}
          value={counts}
          onChange={setListenCounts}
          testID="listen-counts"
        />
        <ReciterChoice
          label={t('quranAudioPlayer.reciterLabel')}
          value={reciter}
          onChange={setReciter}
        />
      </ScrollView>
    </Sheet>
  );
}
