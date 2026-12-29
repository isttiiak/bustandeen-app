import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Sheet } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** The "how to read this" topics (web `CHART_INFO`); title and body are `salatAnalytics.info.<topic>Title/Body`. */
export const INFO_TOPICS = [
  'byWeekday',
  'howPrayed',
  'kazaDebtChart',
  'bounceBack',
  'mosqueTrend',
  'prayerCalendar',
  'journey',
  'kazaInsights',
] as const;
export type InfoTopic = (typeof INFO_TOPICS)[number];

/** A section heading with its info button (web SECTION_TITLE + InfoButton). */
export function ChartTitle({
  title,
  topic,
  onInfo,
  icon = 'chart',
  aside,
}: {
  title: string;
  topic?: InfoTopic;
  onInfo?: (topic: InfoTopic) => void;
  icon?: IconName | null;
  /** A small note after the title, e.g. "Last 90 days". */
  aside?: string;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row flex-wrap items-center gap-x-2">
      {icon ? <Icon name={icon} size={20} color="emerald" /> : null}
      <Text weight="bold" accessibilityRole="header" className="shrink">
        {title}
      </Text>
      {topic && onInfo ? (
        <PressableScale
          haptic="select"
          onPress={() => onInfo(topic)}
          accessibilityRole="button"
          accessibilityLabel={t(`salatAnalytics.info.${topic}Title`)}
          className="h-[48px] w-[48px] items-center justify-center rounded-full"
          testID={`info-${topic}`}
        >
          <Icon name="info" size={18} color="ink" />
        </PressableScale>
      ) : null}
      {aside ? (
        <Text variant="caption" tone="muted">
          {aside}
        </Text>
      ) : null}
    </View>
  );
}

/** One sheet serves every chart's explanation (web ChartInfoModal). */
export function InfoSheet({ topic, onClose }: { topic: InfoTopic | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={topic != null}
      onClose={onClose}
      title={topic ? t(`salatAnalytics.info.${topic}Title`) : undefined}
      closeLabel={t('app.closeSheet')}
    >
      {topic ? (
        <ScrollView contentContainerStyle={{ gap: 16 }}>
          <Text tone="muted">{t(`salatAnalytics.info.${topic}Body`)}</Text>
          <Button label={t('app.closeSheet')} variant="secondary" onPress={onClose} fill />
        </ScrollView>
      ) : null}
    </Sheet>
  );
}
