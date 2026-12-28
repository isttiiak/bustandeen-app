import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Lang } from '@/lib/i18n';
import { digits } from '@/lib/format';
import { Card, Tile } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text, type TextTone } from '@/ui/Text';

import { breakdownShares, jumuahRate, showResetNote } from '../../logic/analytics';
import type { SalatAnalytics } from '../../types';
import { PrayerMark } from '../PrayerMark';

/** The period note, the stat tiles and the overall breakdown (the website's SalatAnalyticsSummary). */
export function AnalyticsSummary({
  data,
  days,
  owed,
  sister,
  excused,
  discreet,
  flowers,
  lang,
}: {
  data: SalatAnalytics;
  days: number;
  /** The kaza debt now (`/salat/debt`), not of the window, as on the website. */
  owed: number;
  sister: boolean;
  /** Her excused days in the window; null while they are not known. */
  excused: number | null;
  /** Discreet mode: no number of days, which would tell how many were left out. */
  discreet: boolean;
  /** Her calendar shows its flowers (never in discreet mode): the days left out may be named. */
  flowers: boolean;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const n = (v: number) => digits(v, lang);
  // No prayer was due in the window (all of it excused): no rate, not 0% (web).
  const rate = data.totalPossiblePrayers > 0 ? `${n(data.completionRate)}%` : '-';
  const jumuah = jumuahRate(data, sister);
  const tiles: { label: string; value: string; tone: TextTone }[] = [
    { label: t('salatAnalytics.completion'), value: rate, tone: 'emerald' },
    { label: t('salatAnalytics.currentStreak'), value: n(data.currentStreak), tone: 'gold' },
    { label: t('salatAnalytics.bestRun'), value: n(data.bestStreak), tone: 'info' },
    { label: t('salatAnalytics.naflDays'), value: n(data.naflDays ?? 0), tone: 'warm' },
    { label: t('salatAnalytics.kazaDebt'), value: n(owed), tone: 'pink' },
    ...(jumuah != null
      ? [
          {
            label: t('salatAnalytics.jumuahAttendance'),
            value: `${n(jumuah)}%`,
            tone: 'gold' as const,
          },
        ]
      : []),
  ];
  const share = breakdownShares(data);
  const legend = [
    { label: t('salatAnalytics.onTime'), count: data.completedCount, dot: 'bg-emerald' },
    { label: t('salatAnalytics.kaza'), count: data.kazaCount, dot: 'bg-gold' },
    { label: t('salatAnalytics.missed'), count: data.missedCount, dot: 'bg-data-none' },
    { label: t('salatAnalytics.mosque'), count: data.mosqueCount, dot: 'bg-info' },
    { label: t('salatAnalytics.jamat'), count: data.jamaatCount, dot: 'bg-info' },
  ];
  const notes = [
    `${discreet ? t('app.salat.completionFormula') : t('salatAnalytics.completionFormula', { days: n(data.totalDays) })} ${rate}`,
    t('salatAnalytics.missedNote'),
    t('salatAnalytics.mosqueJamatNote'),
  ];

  return (
    <View className="gap-3" testID="analytics-summary">
      {flowers && excused ? (
        <View className="flex-row items-center gap-3 rounded-control border border-pink/30 bg-pink/10 px-4 py-3">
          <PrayerMark kind="excused" size={20} onHero={false} />
          <Text variant="small" tone="muted" className="flex-1">
            {t('salatAnalytics.excusedDaysNote', { days: n(excused) })}
          </Text>
        </View>
      ) : null}
      {showResetNote(data, days, excused) ? (
        <View className="flex-row items-center gap-3 rounded-control border border-emerald/20 bg-emerald/10 px-4 py-3">
          <Icon name="refresh" size={20} color="emerald" />
          <Text variant="small" tone="muted" className="flex-1">
            {discreet
              ? t('app.salat.countsFromStart')
              : t('salatAnalytics.resetNote', {
                  actual: n(data.totalDays),
                  requested: n(data.periodDays),
                })}
          </Text>
        </View>
      ) : null}

      <View className="flex-row flex-wrap" style={{ marginHorizontal: -6 }}>
        {tiles.map((s) => (
          <View key={s.label} className="w-1/2 p-1.5">
            <Tile className="gap-1">
              <Text variant="title" display weight="bold" tone={s.tone} tabular tight>
                {s.value}
              </Text>
              <Text variant="caption" weight="bold" tone="muted" className="text-center uppercase">
                {s.label}
              </Text>
            </Tile>
          </View>
        ))}
      </View>

      <Card className="gap-3 p-4">
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text weight="bold" accessibilityRole="header">
            {t('salatAnalytics.overallBreakdown')}
          </Text>
          {discreet ? null : (
            <Text variant="caption" tone="muted">
              {t('salatAnalytics.totalSummary', {
                days: n(data.totalDays),
                total: n(data.totalPossiblePrayers),
              })}
            </Text>
          )}
        </View>
        <View
          className="h-4 flex-row overflow-hidden rounded-full bg-ink/10"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View className="h-full bg-emerald" style={{ width: `${share.done}%` }} />
          <View className="h-full bg-gold" style={{ width: `${share.kaza}%` }} />
          <View className="h-full bg-data-none" style={{ width: `${share.missed}%` }} />
        </View>
        <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((l) => (
            <View key={l.label} className="flex-row items-center gap-1.5">
              <View className={`h-2.5 w-2.5 rounded-sm ${l.dot}`} />
              <Text variant="caption" tone="muted">
                {l.label}
              </Text>
              <Text variant="caption" weight="bold" tabular>
                {n(l.count)}
              </Text>
            </View>
          ))}
        </View>
        <View className="gap-1 border-t border-emerald/10 pt-2">
          {notes.map((note) => (
            <View key={note} className="flex-row items-start gap-1.5">
              <Icon name="info" size={14} color="ink" />
              <Text variant="caption" tone="muted" className="flex-1">
                {note}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}
