import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/ui/Text';

import { PrayerMark } from './PrayerMark';

const PHRASES = ['excusedCard.phrase1', 'excusedCard.phrase2', 'excusedCard.phrase3'] as const;

/**
 * Shown in place of the prayer cards on her Rayhanah days (the website's `ExcusedCard`, salat): a flower, a calm
 * line that changes each day, and why there is nothing to log, with its source (Sahih Muslim 335, in the
 * website's reference register). Nothing about her days is shown beyond this.
 */
/** `date`: the day shown, so the line is the same all day (the website changes it each UTC day). */
export function ExcusedDayCard({ date }: { date: string }) {
  const { t } = useTranslation();
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  const phrase = PHRASES[day % PHRASES.length] ?? PHRASES[0];
  return (
    <View
      className="items-center gap-3 rounded-card border border-pink/40 bg-pink/10 p-6"
      testID="excused-day"
      accessible
    >
      <View className="h-14 w-14 items-center justify-center rounded-full border border-pink/40 bg-pink/10">
        <PrayerMark kind="excused" size={28} onHero={false} />
      </View>
      <Text variant="title" weight="bold" className="text-center">
        {t('excusedCard.heading')}
      </Text>
      <Text weight="semibold" className="text-center">
        {t(phrase)}
      </Text>
      <Text variant="small" tone="muted" className="text-center">
        {t('excusedCard.salatExplanation')}
      </Text>
      <Text variant="caption" tone="muted" className="text-center">
        {t('excusedCard.source')}
      </Text>
    </View>
  );
}
