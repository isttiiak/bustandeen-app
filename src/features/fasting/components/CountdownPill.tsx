import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { formatCountdown } from '@/features/home/schedule';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

/** The number a fasting person keeps glancing at (web `RamadanDayArch`). It ticks by itself, so the page does not. */
export function CountdownPill({
  next,
  until,
  lang,
}: {
  next: 'suhoor' | 'iftar';
  until: Date;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = t(next === 'suhoor' ? 'app.ramadanDay.suhoorEndsIn' : 'ramadan.iftarIn');
  const left = digits(formatCountdown(until.getTime() - now), lang);
  return (
    <View
      className="flex-row items-center gap-3 self-center rounded-full border border-border bg-deep px-5 py-2"
      accessible
      accessibilityLabel={`${label} ${left}`}
      testID="ramadan-clock"
    >
      <Icon
        name={next === 'suhoor' ? 'moon' : 'sun'}
        size={22}
        color={next === 'suhoor' ? 'info' : 'gold'}
      />
      <View>
        <Text variant="caption" tone="muted" weight="semibold" tight>
          {label}
        </Text>
        <Text variant="title" weight="bold" tabular tight>
          {left}
        </Text>
      </View>
    </View>
  );
}
