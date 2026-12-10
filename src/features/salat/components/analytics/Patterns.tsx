import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import {
  howPrayed,
  missedReasons,
  weekdayBars,
  type BounceBack,
} from '../../logic/analyticsCharts';
import type { SalatAnalytics } from '../../types';

import { ChartTitle, type InfoTopic } from './InfoSheet';

type Info = (topic: InfoTopic) => void;

/** Completion by day of the week, Friday first (the website's SalatWeekdayCard). Not a timeline. */
export function WeekdayCard({
  data,
  dayLabels,
  lang,
  onInfo,
}: {
  data: SalatAnalytics;
  /** Friday first. */
  dayLabels: readonly string[];
  lang: Lang;
  onInfo: Info;
}) {
  const { t } = useTranslation();
  const bars = weekdayBars(data.byWeekday);
  return (
    <Card className="gap-3 p-4" testID="by-weekday">
      <ChartTitle title={t('salatAnalytics.byWeekday')} topic="byWeekday" onInfo={onInfo} />
      <View className="h-28 flex-row items-end gap-2">
        {bars.map((b, i) => (
          <View
            key={b.jsDay}
            className="h-full flex-1 items-center justify-end gap-1"
            accessible
            accessibilityLabel={`${dayLabels[i] ?? ''}: ${b.has ? `${digits(b.pct, lang)}%` : '-'}`}
          >
            <Text variant="caption" weight="bold" tone="muted" tight>
              {b.has ? `${digits(b.pct, lang)}%` : ' '}
            </Text>
            <View className="w-full flex-1 justify-end">
              <View
                className="w-full rounded-t bg-emerald"
                style={{ height: `${b.height}%`, opacity: b.opacity }}
              />
            </View>
            <Text variant="caption" tone="muted" tight>
              {dayLabels[i]}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Done, Kaza and kaza paid back (the website's "How You Prayed"); never the time a button was tapped. */
export function HowPrayedCard({
  data,
  lang,
  onInfo,
}: {
  data: SalatAnalytics;
  lang: Lang;
  onInfo: Info;
}) {
  const { t } = useTranslation();
  const h = howPrayed(data);
  if (!h) return null;
  const rows = [
    { label: t('salatAnalytics.howPrayedDone'), count: h.done, cls: 'bg-emerald' },
    { label: t('salatAnalytics.howPrayedKaza'), count: h.kaza, cls: 'bg-gold' },
    { label: t('salatAnalytics.howPrayedRepaid'), count: h.repaid, cls: 'bg-info' },
  ];
  return (
    <Card className="gap-3 p-4" testID="how-prayed">
      <ChartTitle title={t('salatAnalytics.howPrayed')} topic="howPrayed" onInfo={onInfo} />
      <View
        className="h-4 flex-row overflow-hidden rounded-full bg-ink/10"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {rows.map((r) => (
          <View
            key={r.label}
            className={`h-full ${r.cls}`}
            style={{ width: `${(r.count / h.total) * 100}%` }}
          />
        ))}
      </View>
      <Legend rows={rows} lang={lang} />
      <Text variant="caption" tone="muted">
        {t('salatAnalytics.howPrayedHint')}
      </Text>
    </Card>
  );
}

/** The reasons picked after a Miss, most first (only ones actually picked). */
export function MissedReasonsCard({ data, lang }: { data: SalatAnalytics; lang: Lang }) {
  const { t } = useTranslation();
  const list = missedReasons(data.missedReasons);
  if (list.length === 0) return null;
  return (
    <Card className="gap-3 p-4" testID="missed-reasons">
      <ChartTitle title={t('salatAnalytics.missedReasonsTitle')} />
      <View className="flex-row flex-wrap gap-2">
        {list.map(([reason, count]) => (
          <View
            key={reason}
            className="flex-row items-center gap-1.5 rounded-control border border-border bg-surface/50 px-2.5 py-1"
          >
            <Text variant="caption" tone="muted">
              {t(`salatTracker.missedReason.${reason}`, { defaultValue: reason })}
            </Text>
            <Text variant="caption" weight="bold" tabular>
              {digits(count, lang)}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="caption" tone="muted">
        {t('salatAnalytics.missedReasonsHint')}
      </Text>
    </Card>
  );
}

/** After a day with a missed prayer, how often the next day has all five (the website's SalatBounceBackCard). */
export function BounceBackCard({
  bounce,
  lang,
  onInfo,
}: {
  bounce: BounceBack | undefined;
  lang: Lang;
  onInfo: Info;
}) {
  const { t } = useTranslation();
  if (!bounce?.available) return null;
  const cells = [
    {
      label: t('salatAnalytics.bounceBackAfterSlip'),
      rate: bounce.afterSlipRate ?? 0,
      days: bounce.afterSlipDays,
      box: 'border-gold/25 bg-gold/10',
      tone: 'gold' as const,
    },
    {
      label: t('salatAnalytics.bounceBackAfterFull'),
      rate: bounce.afterFullRate ?? 0,
      days: bounce.afterFullDays,
      box: 'border-emerald/25 bg-emerald/10',
      tone: 'emerald' as const,
    },
  ];
  return (
    <Card className="gap-3 p-4" testID="bounce-back">
      <ChartTitle title={t('salatAnalytics.bounceBackTitle')} topic="bounceBack" onInfo={onInfo} />
      <Text variant="small" tone="muted">
        {t('salatAnalytics.bounceBackDesc')}
      </Text>
      {cells.map((c) => (
        <View key={c.label} className={`gap-0.5 rounded-control border p-3 ${c.box}`}>
          <Text variant="caption" tone="muted">
            {c.label}
          </Text>
          <Text variant="lead" weight="bold" tone={c.tone} tabular>
            {`${digits(c.rate, lang)}%`}
          </Text>
          <Text variant="caption" tone="muted">
            {`${t('salatAnalytics.bounceBackNextFull')} · ${t('salatAnalytics.bounceBackDays', { n: digits(c.days, lang) })}`}
          </Text>
        </View>
      ))}
      <Text variant="caption" tone="muted">
        {t('salatAnalytics.bounceBackHint')}
      </Text>
    </Card>
  );
}

/** A colour key with counts. */
export function Legend({
  rows,
  lang,
}: {
  rows: readonly { label: string; count?: number; cls: string }[];
  lang: Lang;
}) {
  return (
    <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
      {rows.map((r) => (
        <View key={r.label} className="flex-row items-center gap-1.5">
          <View className={`h-2.5 w-2.5 rounded-sm ${r.cls}`} />
          <Text variant="caption" tone="muted">
            {r.label}
          </Text>
          {r.count != null ? (
            <Text variant="caption" weight="bold" tabular>
              {digits(r.count, lang)}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
