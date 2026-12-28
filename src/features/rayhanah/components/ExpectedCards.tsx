import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { dayText } from '../logic/dayText';
import type { Expected, RamadanPlan } from '../logic/expected';
import { spanText } from './RayhanahCards';

/** On the arch: when her next period may begin (web `RayhanahArch`). */
export function ExpectedNote({ expected }: { expected: Expected }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { inDays, start, cycleDays, own } = expected;
  const num = (n: number) => digits(n, lang);
  const line = 'self-stretch text-center';
  if (inDays < 0)
    return (
      <Text variant="small" tone="hero" fullWidth className={line} testID="expected-passed">
        {t('rayhanah.expected.passed', { date: dayText(start, lang) })}
      </Text>
    );
  return (
    <View className="gap-3 self-stretch" testID="expected">
      {inDays <= 7 ? (
        <View className="gap-1 rounded-control border border-hero-gold/40 bg-hero-gold/10 p-3">
          <Text weight="bold" tone="hero" fullWidth className={line}>
            {inDays === 0
              ? t('rayhanah.expected.today')
              : inDays === 1
                ? t('rayhanah.expected.tomorrow')
                : t('rayhanah.expected.inDays', { n: num(inDays) })}
          </Text>
          <Text variant="small" tone="hero" fullWidth className={`${line} opacity-80`}>
            {t('rayhanah.expected.gentle')}
          </Text>
        </View>
      ) : null}
      <View>
        <Text variant="small" tone="hero" fullWidth className={`${line} opacity-80`}>
          {t('rayhanah.expected.next')}
        </Text>
        <Text variant="lead" weight="bold" tone="heroPink" fullWidth className={line}>
          {dayText(start, lang)}
        </Text>
        <Text variant="small" tone="hero" fullWidth className={`${line} opacity-80`}>
          {t(own ? 'rayhanah.expected.average' : 'rayhanah.expected.assumed', {
            n: num(cycleDays),
          })}
        </Text>
      </View>
    </View>
  );
}

/** Which days of Ramadan her period may take, so that she can plan the month. It excuses nothing. */
export function RamadanPlanCard({ plan, today }: { plan: RamadanPlan; today: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const num = (n: number) => digits(n, lang);
  return (
    <Card className="gap-2.5 p-4" testID="ramadan-plan">
      <View className="flex-row items-center gap-2">
        <Icon name="moon" size={20} color="gold" />
        <Text variant="lead" display weight="bold" className="flex-1" accessibilityRole="header">
          {t('rayhanah.plan.title')}
        </Text>
      </View>
      {plan.spans.map((s) => (
        <View
          key={s.from}
          className="gap-0.5 rounded-control border border-pink/40 bg-pink/10 p-3"
          accessible
        >
          <Text variant="small" tone="muted">
            {t('rayhanah.plan.may')}
          </Text>
          <Text weight="bold">
            {s.from === s.to ? dayText(s.from, lang) : spanText(s.from, s.to, today, lang)}
          </Text>
          <Text variant="small" tone="muted" fullWidth>
            {s.firstFast === s.lastFast
              ? t('rayhanah.plan.fast', { a: num(s.firstFast) })
              : t('rayhanah.plan.fasts', { a: num(s.firstFast), b: num(s.lastFast) })}
          </Text>
        </View>
      ))}
      <Text fullWidth>
        {plan.fasts === 0
          ? t('rayhanah.plan.none')
          : t('rayhanah.plan.makeUp', { count: plan.fasts, n: num(plan.fasts) })}
      </Text>
      <Text variant="small" tone="muted" fullWidth>
        {t('rayhanah.plan.note')}
      </Text>
    </Card>
  );
}
