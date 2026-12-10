import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import type { KazaInsights } from '../../logic/analyticsCharts';
import { PRAYER_IDS } from '../../types';

import { ChartTitle, type InfoTopic } from './InfoSheet';

/** Oldest kaza still owed, how fast kaza is paid back, and per prayer (the website's SalatKazaInsightsCard).
 *  Only from prayers with an exact missed date; shown once the ledger has one. */
export function KazaInsightsCard({
  insights,
  lang,
  onInfo,
}: {
  insights: KazaInsights | undefined;
  lang: Lang;
  onInfo: (topic: InfoTopic) => void;
}) {
  const { t } = useTranslation();
  if (!insights || (insights.itemizedOwedCount <= 0 && insights.itemizedPaidCount <= 0))
    return null;
  const n = (v: number) => digits(v, lang);
  const per = PRAYER_IDS.flatMap((id) => {
    const p = insights.perPrayer?.[id];
    return p ? [{ id, ...p }] : [];
  });
  return (
    <Card className="gap-3 p-4" testID="kaza-insights">
      <ChartTitle
        title={t('salatAnalytics.kazaInsightsTitle')}
        topic="kazaInsights"
        onInfo={onInfo}
      />
      {insights.oldestOwed ? (
        <View className="gap-0.5 rounded-control border border-data-none/30 bg-data-none/10 p-3">
          <Text variant="caption" tone="muted">
            {t('salatAnalytics.kazaOldestOwed')}
          </Text>
          <Text variant="small" weight="bold">
            {`${t(`salatAnalytics.prayerName.${insights.oldestOwed.prayer}`)} · ${civil(insights.oldestOwed.missedDate, lang, { day: 'numeric', month: 'short', year: 'numeric' })}`}
          </Text>
        </View>
      ) : null}
      {insights.avgPayoffDays != null ? (
        <View className="gap-0.5 rounded-control border border-emerald/25 bg-emerald/10 p-3">
          <Text variant="caption" tone="muted">
            {t('salatAnalytics.kazaAvgPayoff')}
          </Text>
          <Text variant="small" weight="bold" tone="emerald">
            {t('salatAnalytics.kazaAvgPayoffDays', { days: n(insights.avgPayoffDays) })}
          </Text>
        </View>
      ) : null}
      {per.length > 0 ? (
        <View className="gap-1.5">
          <Text variant="caption" weight="bold" tone="muted" className="uppercase">
            {t('salatAnalytics.kazaPerPrayer')}
          </Text>
          {per.map((p) => (
            <View
              key={p.id}
              className="flex-row items-center justify-between gap-2 rounded-control border border-border bg-surface/50 px-3 py-2"
            >
              <Text variant="small" tone="muted">
                {t(`salatAnalytics.prayerName.${p.id}`)}
              </Text>
              <Text variant="caption" tone="muted">
                {[
                  p.owedCount > 0 ? t('salatAnalytics.kazaOwedCount', { n: n(p.owedCount) }) : null,
                  p.avgPayoffDays != null
                    ? t('salatAnalytics.kazaAvgPayoffDays', { days: n(p.avgPayoffDays) })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text variant="caption" tone="muted">
        {t('salatAnalytics.kazaInsightsHint')}
      </Text>
    </Card>
  );
}
