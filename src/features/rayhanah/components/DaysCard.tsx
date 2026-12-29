import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { Flower } from './Flower';

const ROWS = [
  { icon: 'mosque', text: 'excusedCard.salatExplanation' },
  { icon: 'moon', text: 'excusedCard.fastingExplanation' },
  { icon: 'book', text: 'quranAudioPlayer.rayhanahNote' },
  { icon: 'chart', text: 'app.rayhanahDays.statistics' },
  { icon: 'bell', text: 'app.reminders.herDays' },
] as const satisfies readonly { icon: IconName; text: string }[];

/**
 * What her days mean for prayer, fasting, listening, the statistics and the reminders: the notes that stood on those pages,
 * now only here (owner, 2026-12-29). The source is the website's (Sahih Muslim 335).
 */
export function DaysCard({ excused }: { excused: boolean }) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 border-pink/40 p-4" testID="rayhanah-days">
      <View className="flex-row items-center gap-2.5">
        <Flower size={22} />
        <Text variant="lead" display weight="bold" className="flex-1" accessibilityRole="header">
          {t(excused ? 'excusedCard.heading' : 'app.rayhanahDays.title')}
        </Text>
      </View>
      {ROWS.map((r) => (
        <View key={r.text} className="flex-row items-start gap-3" accessible>
          <Icon name={r.icon} size={18} color="pink" />
          <Text variant="small" className="flex-1" fullWidth>
            {t(r.text)}
          </Text>
        </View>
      ))}
      <Text variant="caption" tone="muted">
        {t('excusedCard.source')}
      </Text>
    </Card>
  );
}
