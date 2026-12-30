import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { Recitation } from '../hooks/useRecitation';
import { RECITATION_SPEEDS, setSpeed, useListenPrefs } from '../listenPrefs';
import type { Reciting } from '../logic/ayahRecitation';
import { nameOf } from '../logic/names';

/** Under the text while an āyah is recited: pause, speed, stop (web `RecitationBar`; the volume is the phone's own). */
export function RecitationBar({
  reciting,
  recitation,
}: {
  reciting: Reciting;
  recitation: Recitation;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const { speed } = useListenPrefs();
  const { phase, surah, ayah } = reciting;
  const following = RECITATION_SPEEDS[RECITATION_SPEEDS.findIndex((s) => s === speed) + 1];
  const pace = `${digits(speed, lang)}×`;
  return (
    <View className="flex-row items-center gap-2" testID="recitation-bar">
      <PressableScale
        onPress={recitation.toggle}
        disabled={phase === 'loading'}
        accessibilityRole="button"
        accessibilityLabel={t(phase === 'paused' ? 'quranReader.resume' : 'quranReader.pause')}
        accessibilityState={{ busy: phase === 'loading' }}
        className="h-tap w-tap items-center justify-center rounded-full border border-emerald bg-emerald-dim"
        testID="recitation-toggle"
      >
        {phase === 'loading' ? (
          <ActivityIndicator color={theme.color('on-color')} />
        ) : (
          <Icon
            name={phase === 'paused' ? 'play-solid' : 'pause-solid'}
            size={22}
            color="on-color"
          />
        )}
      </PressableScale>
      <Text variant="small" weight="bold" numberOfLines={1} className="flex-1">
        {`${nameOf(surah, lang)} · ${digits(ayah, lang)}`}
      </Text>
      <PressableScale
        onPress={() => setSpeed(following ?? RECITATION_SPEEDS[0])}
        accessibilityRole="button"
        accessibilityLabel={`${t('quranSettings.speedTitle')}: ${pace}`}
        className="min-h-tap min-w-[56px] items-center justify-center rounded-control border border-edge bg-deep px-1"
        testID="recitation-speed"
      >
        <Text tight variant="caption" weight="bold" tabular>
          {pace}
        </Text>
      </PressableScale>
      <IconButton
        plain
        icon="close"
        label={t('quranReader.stopRecitation')}
        onPress={recitation.stop}
        testID="recitation-stop"
      />
    </View>
  );
}
