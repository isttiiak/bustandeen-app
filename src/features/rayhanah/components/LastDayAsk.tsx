import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { useAsksLastDay } from '../hooks/useRayhanahExcuse';

/** On the rest cards, past the longest days of her school: which was her last excused day? (web `ExcusedCard`). Until she
 *  answers on her page nothing counts as missed. Never shown in discreet mode. */
export function LastDayAsk() {
  const { t } = useTranslation();
  const router = useRouter();
  if (!useAsksLastDay()) return null;
  return (
    <PressableScale
      onPress={() => router.push('/rayhanah')}
      accessibilityRole="button"
      accessibilityLabel={t('home.rayhanahLastDay')}
      containerClassName="self-stretch"
      className="min-h-tap flex-row items-center gap-3 rounded-control border border-gold/40 bg-gold/10 px-4 py-3"
      testID="last-day-ask"
    >
      <Text variant="small" weight="bold" className="flex-1">
        {t('home.rayhanahLastDay')}
      </Text>
      <Icon name="chevron-end" size={16} color="gold" mirrorInRtl />
    </PressableScale>
  );
}
