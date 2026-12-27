import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Lang } from '@/lib/i18n';
import { digits } from '@/lib/format';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { SectionTitle } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import type { ColorName } from '@/theme/tokens';

import { prayerShare } from '../../logic/analytics';
import { PRAYER_IDS, type SalatAnalytics } from '../../types';

/** One card per prayer: how many were prayed, the counts and the streaks (the website's SalatPerPrayerCards). */
export function PerPrayerCards({
  data,
  discreet,
  lang,
}: {
  data: SalatAnalytics;
  /** Discreet mode: no "23/24 days", which would tell how many were left out. */
  discreet: boolean;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const n = (v: number) => digits(v, lang);
  const stat = (icon: IconName, color: ColorName, text: string, wide = false) => (
    <View
      key={text}
      className={`flex-row items-center gap-1.5 ${wide ? 'w-full' : 'w-1/2'} py-0.5`}
    >
      <Icon name={icon} size={14} color={color} />
      <Text variant="caption" tone="muted" className="flex-1" numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
  return (
    <View className="gap-3" testID="per-prayer">
      <SectionTitle icon="chart">{t('salatAnalytics.perPrayer')}</SectionTitle>
      {PRAYER_IDS.map((id) => {
        const { stats, done, pct } = prayerShare(data.perPrayer[id], data.totalDays);
        return (
          <Card key={id} className="gap-2 p-4" testID={`per-prayer-${id}`}>
            <View className="flex-row items-baseline justify-between">
              <Text variant="title" display weight="bold">
                {t(`salatAnalytics.prayerName.${id}`)}
              </Text>
              <Text variant="title" weight="bold" tabular>
                {`${n(pct)}%`}
              </Text>
            </View>
            {discreet ? null : (
              <Text variant="caption" tone="muted">
                {t('salatAnalytics.prayedFormula', { done: n(done), total: n(data.totalDays) })}
              </Text>
            )}
            <View className="h-1.5 overflow-hidden rounded-full bg-ink/10">
              <View className="h-full rounded-full bg-data-good" style={{ width: `${pct}%` }} />
            </View>
            <View className="flex-row flex-wrap">
              {stat(
                'check',
                'data-good',
                t('salatAnalytics.onTimeStat', { count: n(stats.completed) })
              )}
              {stat('clock', 'data-mid', t('salatAnalytics.kazaStat', { count: n(stats.kaza) }))}
              {stat(
                'close',
                'data-none',
                t('salatAnalytics.missedStat', { count: n(stats.missed) })
              )}
              {stat('mosque', 'ink', t('salatAnalytics.mosqueStat', { count: n(stats.mosque) }))}
              {stats.tasbeeh > 0
                ? stat(
                    'counter',
                    'ink',
                    t('salatAnalytics.tasbeehStat', { count: n(stats.tasbeeh) }),
                    true
                  )
                : null}
            </View>
            {stats.currentStreak > 0 || stats.bestStreak > 0 ? (
              <View className="flex-row border-t border-border pt-2">
                {stat(
                  'fire',
                  'warm',
                  t('salatAnalytics.prayerStreakCurrent', { count: n(stats.currentStreak) })
                )}
                {stat(
                  'star',
                  'gold',
                  t('salatAnalytics.prayerStreakBest', { count: n(stats.bestStreak) })
                )}
              </View>
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}
