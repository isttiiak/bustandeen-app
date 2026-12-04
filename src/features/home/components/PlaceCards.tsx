import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

/**
 * No saved place: the website's dashed card under the date ("Enable Prayer Times"). It opens the place
 * screen, which shows "Use my location" and the city search side by side; no permission prompt from Home.
 */
export function SetPlaceCard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Card
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('home.enablePrayerTimes')}. ${t('home.enablePrayerTimesDetail')}`}
      testID="home-set-place"
      className="flex-row items-center gap-3 border-dashed px-4 py-4"
    >
      <Icon name="location" size={24} color="emerald" />
      <View className="flex-1">
        <Text weight="semibold">{t('home.enablePrayerTimes')}</Text>
        <Text variant="small" tone="muted">
          {t('home.enablePrayerTimesDetail')}
        </Text>
      </View>
      <Text variant="small" tone="emerald" weight="semibold">
        {t('home.setLocationShort')}
      </Text>
    </Card>
  );
}

/**
 * The phone's clock is on another zone than the saved place (the website's ZoneMismatchCard): times and
 * today's date follow the place until the place is updated or this pair of zones is kept.
 */
export function ZoneMismatchCard({
  place,
  time,
  onKeep,
  onUpdate,
}: {
  place: string;
  time: string;
  onKeep: () => void;
  onUpdate: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 p-4" testID="home-zone-mismatch">
      <View className="flex-row items-start gap-3">
        <Icon name="clock" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text weight="semibold">{t('home.zoneMismatchTitle')}</Text>
          <Text variant="small" tone="muted">
            {t('home.zoneMismatchDesc', { place, time })}
          </Text>
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={t('home.zoneMismatchKeep', { place })}
          variant="secondary"
          onPress={onKeep}
        />
        <Button label={t('home.zoneMismatchUpdate')} onPress={onUpdate} />
      </View>
    </Card>
  );
}
