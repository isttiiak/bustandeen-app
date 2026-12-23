import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { plainText } from '../logic/dayRules';

/** Ramadan is within 30 days and make-up fasts are left (web `RamadanQadaWarning`). */
export function QadaNotice({
  days,
  count,
  onPress,
}: {
  days: number;
  count: number;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const text = plainText(
    t(count === 1 ? 'fasting.ramadanQadaWarningOne' : 'fasting.ramadanQadaWarning', {
      days: days === 1 ? t('fasting.dayOne') : t('fasting.dayMany', { n: digits(days, lang) }),
      count: digits(count, lang) as never,
    })
  );
  return (
    <Card
      className="min-h-tap flex-row items-center gap-3 border-gold/40 p-4"
      onPress={onPress}
      accessibilityLabel={text}
      testID="qada-notice"
    >
      <Icon name="moon" size={22} color="gold" />
      <Text variant="small" className="flex-1">
        {text}
      </Text>
      {onPress ? <Icon name="chevron-end" size={16} color="gold" mirrorInRtl /> : null}
    </Card>
  );
}
