import { formatTime, type PrayerTimesResult } from '@bustandeen/core';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/**
 * The day whose times are listed, with a day back and a day on (owner's phone test, 2026-12-28). It stands under the arch, whose
 * clock stays on now. Another day also says its suhoor and iftar, which the arch gives for today only.
 */
export function DayNav({
  date,
  hijri,
  other,
  onMove,
  onToday,
}: {
  date: string;
  hijri: string;
  /** The day's times when it is not today. */
  other: PrayerTimesResult | null;
  onMove: (delta: 1 | -1) => void;
  onToday: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const time = (d: Date) => digits(formatTime(d), lang);
  return (
    <Card className="gap-1 p-2" testID="pt-day-nav">
      <View className="flex-row items-center gap-2">
        <IconButton
          icon="chevron-start"
          label={t('salatTracker.previousDay')}
          onPress={() => onMove(-1)}
          testID="pt-previous-day"
        />
        <View className="flex-1 items-center" accessible accessibilityLiveRegion="polite">
          <Text weight="bold" fullWidth className="self-stretch text-center" testID="pt-day">
            {date}
          </Text>
          <Text variant="caption" tone="gold" fullWidth className="self-stretch text-center">
            {hijri}
          </Text>
        </View>
        <IconButton
          icon="chevron-end"
          label={t('salatTracker.nextDay')}
          onPress={() => onMove(1)}
          testID="pt-next-day"
        />
      </View>
      {other ? (
        <View className="flex-row flex-wrap items-center justify-center gap-x-4 border-t border-border/60 pt-1">
          <Text variant="small" tone="muted" tabular testID="pt-day-fast">
            {`${t('prayerTimes.suhoorEnds')} ${time(other.sehri)} · ${t('prayerTimes.iftar')} ${time(other.maghrib)}`}
          </Text>
          <PressableScale
            haptic="select"
            onPress={onToday}
            accessibilityRole="button"
            className="min-h-tap justify-center"
            testID="pt-today"
          >
            <Text variant="small" tone="emerald" weight="bold">
              {t('app.prayerTimes.backToToday')}
            </Text>
          </PressableScale>
        </View>
      ) : null}
    </Card>
  );
}
