import type { DayStartMode } from '@bustandeen/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { useSavedPlace } from '@/features/place/store';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Overlays';
import { pickedBox, PickedMark, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { chooseDayStart, DAY_START_MODES, useDayStart } from '../dayStart';

// When the counter day starts (web `SettingsDayStartSection` and `TrackingDayInfoModal`), with the website's words.

const WORDS = {
  fajr: {
    label: 'settings.dayStartFajr',
    detail: 'settings.dayStartFajrDetail',
    info: 'settings.dayStartFajrInfoBody',
  },
  midnight: {
    label: 'settings.dayStartMidnight',
    detail: 'settings.dayStartMidnightDetail',
    info: 'settings.dayStartMidnightInfoBody',
  },
  maghrib: {
    label: 'settings.dayStartMaghrib',
    detail: 'settings.dayStartMaghribDetail',
    info: 'settings.dayStartMaghribInfoBody',
  },
} as const satisfies Record<DayStartMode, unknown>;

function Choice({
  mode,
  selected,
  onInfo,
}: {
  mode: DayStartMode;
  selected: boolean;
  onInfo: () => void;
}) {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  const label = t(WORDS[mode].label);
  const detail = t(WORDS[mode].detail);
  return (
    <View
      className={`flex-row items-center rounded-control ${pickedBox(selected)}`}
      style={pickedShadow(selected)}
    >
      <PressableScale
        haptic="select"
        onPress={() => chooseDayStart(mode)}
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected }}
        accessibilityLabel={`${label}, ${detail}`}
        testID={`day-start-${mode}`}
        containerClassName="flex-1"
        className="min-h-tap flex-row items-center gap-3 py-3 ps-3"
      >
        <PickedMark on={selected} />
        <View className="flex-1">
          <Text weight={selected ? 'bold' : 'medium'}>{label}</Text>
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        </View>
      </PressableScale>
      <PressableScale
        onPress={onInfo}
        accessibilityRole="button"
        accessibilityLabel={t('settings.dayStartInfoAria', { option: label })}
        testID={`day-start-info-${mode}`}
        className="h-tap w-tap items-center justify-center"
      >
        <Icon name="info" size={20} color="gold" />
      </PressableScale>
    </View>
  );
}

export function DayStartSetting() {
  const { t } = useTranslation();
  const mode = useDayStart();
  const place = useSavedPlace();
  // The sheet keeps its text while it slides away.
  const [info, setInfo] = useState<{ mode: DayStartMode; open: boolean }>({
    mode: 'fajr',
    open: false,
  });
  const words = WORDS[info.mode];

  return (
    <View className="gap-2">
      <View className="gap-2" accessibilityRole="radiogroup">
        {DAY_START_MODES.map((m) => (
          <Choice
            key={m}
            mode={m}
            selected={m === mode}
            onInfo={() => setInfo({ mode: m, open: true })}
          />
        ))}
      </View>
      {mode !== 'midnight' && !place ? (
        <View className="flex-row gap-2" testID="day-start-nudge">
          <Icon name="warning" size={18} color="gold" />
          <Text variant="small" tone="gold" className="flex-1">
            {t('app.settings.dayStartNudge')}
          </Text>
        </View>
      ) : null}
      <Sheet
        visible={info.open}
        onClose={() => setInfo((i) => ({ ...i, open: false }))}
        title={t(words.label)}
        closeLabel={t('app.closeSheet')}
      >
        {/* The gesture-handler ScrollView scrolls inside the draggable sheet (as ZikrListSheet). */}
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 8 }} testID="day-start-text">
          {t(words.info)
            .split('\n\n')
            .map((p) => (
              <Text key={p} variant="small" className="self-stretch" fullWidth>
                {p}
              </Text>
            ))}
          <Text variant="small" tone="muted" className="self-stretch" fullWidth>
            {t('settings.dayStartInfoAppliesTo')}
          </Text>
        </ScrollView>
      </Sheet>
    </View>
  );
}
