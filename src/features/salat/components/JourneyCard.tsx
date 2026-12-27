import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Lang } from '@/lib/i18n';
import { digits } from '@/lib/format';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

/** Says that a journey is on and which of its days this is (web `MusafirBanner`). It is started and ended on the website,
 *  so it says that, and names no ruling (D35). */
export function JourneyCard({ day, lang }: { day: number; lang: Lang }) {
  const { t } = useTranslation();
  return (
    <Card className="p-4" testID="journey">
      <View className="flex-row items-start gap-3" accessible>
        <Icon name="briefcase" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text variant="small" tone="gold" weight="bold">
            {t('app.salat.journeyDay', { day: digits(day, lang) })}
          </Text>
          <Text variant="small" tone="muted">
            {t('app.salat.journeyOn')}
          </Text>
        </View>
      </View>
    </Card>
  );
}
