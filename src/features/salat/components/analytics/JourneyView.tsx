import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import {
  areaResets,
  phaseShares,
  type JourneyPhase,
  type StatsResets,
} from '../../logic/analyticsCharts';

import { ChartTitle, type InfoTopic } from './InfoSheet';

const longDay = (d: string, lang: Lang) =>
  civil(d, lang, { day: 'numeric', month: 'short', year: 'numeric' });

/** Tracking phases cut at each fresh start, newest first, and the reset tracker (the website's
 *  SalatJourneyView with ResetTracker for Salat and Kaza debt). */
export function JourneyView({
  phases,
  loading,
  resets,
  resetsLoading,
  discreet,
  lang,
  onInfo,
}: {
  phases: JourneyPhase[] | undefined;
  loading: boolean;
  resets: StatsResets | undefined;
  resetsLoading: boolean;
  /** Discreet mode: no number of days beside the dates, which would tell how many were left out. */
  discreet: boolean;
  lang: Lang;
  onInfo: (topic: InfoTopic) => void;
}) {
  const { t } = useTranslation();
  const n = (v: number) => digits(v, lang);
  return (
    <View className="gap-3" testID="journey">
      <ChartTitle
        title={t('salatAnalytics.journeyTabTitle')}
        topic="journey"
        onInfo={onInfo}
        icon={null}
      />
      {loading ? <Skeleton height={140} radius={16} /> : null}
      {!loading && phases?.length === 0 ? (
        <Card className="p-8">
          <Text variant="small" tone="muted" className="text-center">
            {t('salatAnalytics.journeyEmpty')}
          </Text>
        </Card>
      ) : null}
      {!loading
        ? phases?.map((phase, i) => {
            const current = phase.to === null;
            const s = phaseShares(phase);
            return (
              <View key={phase.index} className="gap-3">
                {!current ? (
                  <View className="flex-row items-center gap-3">
                    <View className="h-px flex-1 bg-emerald/10" />
                    <View className="flex-row items-center gap-1 rounded-full border border-emerald/20 bg-emerald/10 px-2 py-0.5">
                      <Icon name="refresh" size={12} color="emerald" />
                      <Text variant="caption" weight="semibold" tone="emerald">
                        {`${t('salatAnalytics.journeyReset')}${phase.resetNote ? `: ${phase.resetNote}` : ''}`}
                      </Text>
                    </View>
                    <View className="h-px flex-1 bg-emerald/10" />
                  </View>
                ) : null}
                <View
                  className={`gap-3 rounded-card border p-4 ${current ? 'border-emerald/30 bg-emerald/10' : 'border-border bg-deep'}`}
                  testID={`phase-${phase.index}`}
                >
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="flex-1 gap-0.5">
                      <Text
                        variant="caption"
                        weight="bold"
                        tone={current ? 'emerald' : 'muted'}
                        className="uppercase"
                      >
                        {current
                          ? t('salatAnalytics.journeyCurrent')
                          : t('salatAnalytics.journeyPhase', { n: n(phases.length - i) })}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {`${longDay(phase.from, lang)} – ${phase.to ? longDay(phase.to, lang) : t('salatAnalytics.journeyNow')}`}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text
                        variant="title"
                        weight="bold"
                        tone={current ? 'emerald' : 'muted'}
                        tabular
                      >
                        {`${n(phase.completionRate)}%`}
                      </Text>
                      {discreet ? null : (
                        <Text variant="caption" tone="muted">
                          {t('salatAnalytics.journeyDays', { n: n(phase.days) })}
                        </Text>
                      )}
                    </View>
                  </View>
                  <View
                    className="h-3 flex-row overflow-hidden rounded-full bg-ink/10"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <View className="h-full bg-emerald" style={{ width: `${s.onTimePct}%` }} />
                    <View className="h-full bg-gold" style={{ width: `${s.kazaPct}%` }} />
                    <View className="h-full bg-data-none" style={{ width: `${s.missedPct}%` }} />
                  </View>
                  <View className="flex-row flex-wrap gap-x-3">
                    {[
                      {
                        label: t('salatAnalytics.onTime'),
                        count: s.onTime,
                        tone: 'emerald' as const,
                      },
                      { label: t('salatAnalytics.kaza'), count: phase.kaza, tone: 'gold' as const },
                      {
                        label: t('salatAnalytics.missed'),
                        count: phase.missed,
                        tone: 'danger' as const,
                      },
                    ].map((c) => (
                      <Text key={c.label} variant="caption" weight="bold" tone={c.tone}>
                        {`${n(c.count)} `}
                        <Text variant="caption" tone="muted">
                          {c.label}
                        </Text>
                      </Text>
                    ))}
                  </View>
                </View>
              </View>
            );
          })
        : null}
      <View className="flex-row items-center justify-center gap-1 pt-1">
        <Icon name="info" size={12} color="ink" />
        <Text variant="caption" tone="muted">
          {t('salatAnalytics.journeyNote')}
        </Text>
      </View>
      <ResetTracker resets={resets} loading={resetsLoading} lang={lang} />
    </View>
  );
}

const SHOWN = 3;

/** How many times Salat was started fresh and the Kaza debt reset, with the dates (web ResetTracker). */
function ResetTracker({
  resets,
  loading,
  lang,
}: {
  resets: StatsResets | undefined;
  loading: boolean;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const n = (v: number) => digits(v, lang);
  return (
    <Card className="gap-3 p-4" testID="reset-tracker">
      <View className="gap-1">
        <View className="flex-row items-center gap-2" accessibilityRole="header">
          <Icon name="refresh" size={16} color="gold" />
          <Text weight="bold">{t('journey.trackerTitle')}</Text>
        </View>
        <Text variant="caption" tone="muted">
          {t('journey.trackerSub')}
        </Text>
      </View>
      {loading ? (
        <Text variant="small" tone="muted">
          {t('journey.loading')}
        </Text>
      ) : (
        (['salat', 'kaza'] as const).map((area) => {
          const list = areaResets(resets, area);
          const all = open[area] ?? false;
          const shown = all ? list : list.slice(0, SHOWN);
          return (
            <View
              key={area}
              className="gap-1.5 border-t border-border pt-2.5"
              testID={`reset-tracker-${area}`}
            >
              <View className="flex-row items-baseline justify-between gap-3">
                <Text variant="small" weight="bold">
                  {t(`freshStart.area.${area}`)}
                </Text>
                <Text variant="caption" weight="bold" tone="gold" tabular>
                  {list.length
                    ? t('journey.times', { count: list.length, n: n(list.length) })
                    : t('journey.never')}
                </Text>
              </View>
              {shown.map((r) => (
                <View key={r.resetAt} className="flex-row flex-wrap items-center gap-x-2">
                  <Text variant="caption" weight="semibold">
                    {longDay(r.date, lang)}
                  </Text>
                  {r.all ? (
                    <View className="rounded-full border border-border px-1.5">
                      <Text variant="caption" weight="bold" tone="muted">
                        {t('journey.viaAll')}
                      </Text>
                    </View>
                  ) : null}
                  {typeof r.owedBefore === 'number' ? (
                    <Text variant="caption" tone="muted">
                      {t('journey.owedCleared', { count: r.owedBefore, n: n(r.owedBefore) })}
                    </Text>
                  ) : null}
                  {r.note ? (
                    <Text variant="caption" tone="muted" className="italic">
                      {`“${r.note}”`}
                    </Text>
                  ) : null}
                </View>
              ))}
              {list.length > SHOWN ? (
                <PressableScale
                  onPress={() => setOpen((o) => ({ ...o, [area]: !all }))}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: all }}
                  className="min-h-[48px] justify-center self-start"
                >
                  <Text variant="caption" weight="bold" tone="emerald" className="underline">
                    {all ? t('journey.showLess') : t('journey.showAll', { n: n(list.length) })}
                  </Text>
                </PressableScale>
              ) : null}
            </View>
          );
        })
      )}
    </Card>
  );
}
