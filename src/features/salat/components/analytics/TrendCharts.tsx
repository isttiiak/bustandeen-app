import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { civil } from '@/features/events/logic/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { banglaFont } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import {
  debtChart,
  mosqueChart,
  showsLabel,
  type Bucket,
  type ChartBox,
  type DebtBucket,
  type MosqueBucket,
} from '../../logic/analyticsCharts';

import { ChartTitle, type InfoTopic } from './InfoSheet';
import { Legend } from './Patterns';

const HEIGHT = 200;
const box = (width: number): ChartBox => ({
  width,
  height: HEIGHT,
  pad: { top: 12, right: 8, bottom: 26, left: 30 },
});

/** Room the last label takes from the right edge: a range is wider than a day. */
const lastRoom = (rows: readonly Bucket[]) => {
  const last = rows[rows.length - 1];
  return last && last.weekStart !== last.weekEnd ? 110 : 60;
};

/** "3 Dec", or "3 Dec – 9 Dec" for a bucket longer than a day (the last one always shows its end: today). */
function useBucketLabel(lang: Lang) {
  const day = (d: string) => civil(d, lang, { month: 'short', day: 'numeric' });
  return {
    start: (b: Bucket) => day(b.weekStart),
    range: (b: Bucket) =>
      b.weekStart === b.weekEnd ? day(b.weekStart) : `${day(b.weekStart)} – ${day(b.weekEnd)}`,
  };
}

/** Kaza added (red) against paid back (green) per bucket (the website's KazaDebtChart). Tap a bucket to read it. */
export function KazaDebtChart({
  rows,
  lang,
  onInfo,
}: {
  rows: DebtBucket[];
  lang: Lang;
  onInfo: (topic: InfoTopic) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = useBucketLabel(lang);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const model = width > 0 ? debtChart(rows, box(width)) : null;
  const sel = active != null ? model?.groups[active] : undefined;
  const added = rows.reduce((n, r) => n + r.accumulated, 0);
  const paid = rows.reduce((n, r) => n + r.paidBack, 0);
  return (
    <View className="gap-3" testID="kaza-debt-chart">
      <ChartTitle title={t('salatAnalytics.kazaDebtChart')} topic="kazaDebtChart" onInfo={onInfo} />
      <Card className="gap-2 p-4">
        <Legend
          rows={[
            { label: t('salatAnalytics.kazaDebtAccumulated'), cls: 'bg-data-none' },
            { label: t('salatAnalytics.kazaDebtPaidBack'), cls: 'bg-emerald' },
          ]}
          lang={lang}
        />
        <Text variant="caption" tone="muted" tabular className="min-h-[18px]">
          {sel
            ? `${label.range(sel)}  +${digits(sel.accumulated, lang)} · −${digits(sel.paidBack, lang)}`
            : ''}
        </Text>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: HEIGHT }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${t('salatAnalytics.kazaDebtChart')}: ${t('salatAnalytics.kazaDebtAccumulated')} ${digits(added, lang)}, ${t('salatAnalytics.kazaDebtPaidBack')} ${digits(paid, lang)}`}
        >
          {model ? (
            <Svg width={width} height={HEIGHT}>
              {model.ticks.map((tk) => (
                <Line
                  key={`g${tk.y}`}
                  x1={30}
                  x2={width - 8}
                  y1={tk.y}
                  y2={tk.y}
                  stroke={theme.color('ink')}
                  strokeOpacity={0.12}
                  strokeDasharray="3 3"
                />
              ))}
              {model.ticks.map((tk) => (
                <SvgText
                  key={`t${tk.y}`}
                  x={27}
                  y={tk.y + 4}
                  fontSize={10}
                  {...banglaFont(lang)}
                  textAnchor="end"
                  fill={theme.color('ink')}
                  fillOpacity={0.7}
                >
                  {digits(tk.value, lang)}
                </SvgText>
              ))}
              {model.groups.map((g, i) => {
                const dim = active != null && active !== i ? 0.35 : 1;
                return [
                  <Rect
                    key={`a${i}`}
                    x={g.accX}
                    y={model.base - g.accH}
                    width={model.barW}
                    height={Math.max(0, g.accH)}
                    rx={2}
                    fill={theme.color('data-none')}
                    fillOpacity={0.7 * dim}
                  />,
                  <Rect
                    key={`p${i}`}
                    x={g.paidX}
                    y={model.base - g.paidH}
                    width={model.barW}
                    height={Math.max(0, g.paidH)}
                    rx={2}
                    fill={theme.color('emerald')}
                    fillOpacity={dim}
                  />,
                ];
              })}
              {model.groups.map((g, i) =>
                showsLabel(i, model.groups.length, g.cx, width - 8, lastRoom(rows)) ? (
                  <SvgText
                    key={`l${i}`}
                    x={i === model.groups.length - 1 ? width - 8 : g.cx}
                    y={HEIGHT - 8}
                    fontSize={10}
                    {...banglaFont(lang)}
                    textAnchor={i === model.groups.length - 1 ? 'end' : 'middle'}
                    fill={theme.color('ink')}
                    fillOpacity={0.7}
                  >
                    {i === model.groups.length - 1 ? label.range(g) : label.start(g)}
                  </SvgText>
                ) : null
              )}
              {model.groups.map((g, i) => (
                <Rect
                  key={`h${i}`}
                  x={g.cx - model.groupW / 2}
                  y={0}
                  width={model.groupW}
                  height={model.base}
                  fill="transparent"
                  onPress={() => setActive((a) => (a === i ? null : i))}
                />
              ))}
            </Svg>
          ) : null}
        </View>
        <Text variant="caption" tone="muted">
          {t('salatAnalytics.kazaDebtChartHint')}
        </Text>
      </Card>
    </View>
  );
}

/** The share of prayers at the mosque per bucket, 0 to 100 (the website's MosqueTrendChart). */
export function MosqueTrendChart({
  rows,
  lang,
  onInfo,
}: {
  rows: MosqueBucket[];
  lang: Lang;
  onInfo: (topic: InfoTopic) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = useBucketLabel(lang);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const model = width > 0 ? mosqueChart(rows, box(width)) : null;
  const sel = active != null ? rows[active] : undefined;
  const selPt = active != null ? model?.pts[active] : undefined;
  const lastPt = model?.pts[model.pts.length - 1];
  const emerald = theme.color('emerald');
  const latest = rows[rows.length - 1];
  return (
    <View className="gap-3" testID="mosque-trend">
      <ChartTitle title={t('salatAnalytics.mosqueTrend')} topic="mosqueTrend" onInfo={onInfo} />
      <Card className="gap-2 p-4">
        <Text variant="caption" tone="muted" tabular className="min-h-[18px]">
          {sel
            ? `${label.range(sel)}  ${digits(sel.rate, lang)}% (${t(
                'salatAnalytics.mosqueTrendFraction',
                {
                  mosque: digits(sel.mosqueCount, lang),
                  prayed: digits(sel.prayedCount, lang),
                }
              )})`
            : t('salatAnalytics.mosqueTrendHoverHint')}
        </Text>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: HEIGHT }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={
            latest
              ? `${t('salatAnalytics.mosqueTrend')}: ${label.range(latest)} ${digits(latest.rate, lang)}%`
              : undefined
          }
        >
          {model && lastPt ? (
            <Svg width={width} height={HEIGHT}>
              <Defs>
                <LinearGradient id="mosqueFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0.05" stopColor={emerald} stopOpacity={0.35} />
                  <Stop offset="0.95" stopColor={emerald} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {model.ticks.map((tk) => [
                <Line
                  key={`g${tk.value}`}
                  x1={30}
                  x2={width - 8}
                  y1={tk.y}
                  y2={tk.y}
                  stroke={theme.color('ink')}
                  strokeOpacity={0.12}
                  strokeDasharray="3 3"
                />,
                <SvgText
                  key={`t${tk.value}`}
                  x={27}
                  y={tk.y + 4}
                  fontSize={10}
                  {...banglaFont(lang)}
                  textAnchor="end"
                  fill={theme.color('ink')}
                  fillOpacity={0.7}
                >
                  {`${digits(tk.value, lang)}%`}
                </SvgText>,
              ])}
              <Path d={model.area} fill="url(#mosqueFill)" />
              <Path
                d={model.line}
                fill="none"
                stroke={emerald}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle
                cx={lastPt.x}
                cy={lastPt.y}
                r={3.5}
                fill={emerald}
                stroke={theme.color('deep')}
                strokeWidth={2}
              />
              {selPt ? (
                <>
                  <Line
                    x1={selPt.x}
                    x2={selPt.x}
                    y1={12}
                    y2={model.base}
                    stroke={theme.color('ink')}
                    strokeOpacity={0.25}
                  />
                  <Circle
                    cx={selPt.x}
                    cy={selPt.y}
                    r={4}
                    fill={emerald}
                    stroke={theme.color('void')}
                    strokeWidth={2}
                  />
                </>
              ) : null}
              {rows.map((r, i) =>
                showsLabel(i, rows.length, model.pts[i]!.x, lastPt.x, lastRoom(rows)) ? (
                  <SvgText
                    key={`l${i}`}
                    x={model.pts[i]!.x}
                    y={HEIGHT - 8}
                    fontSize={10}
                    {...banglaFont(lang)}
                    textAnchor={i === rows.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}
                    fill={theme.color('ink')}
                    fillOpacity={0.7}
                  >
                    {i === rows.length - 1 ? label.range(r) : label.start(r)}
                  </SvgText>
                ) : null
              )}
              {rows.map((_, i) => {
                const w = model.stepX || width;
                return (
                  <Rect
                    key={`h${i}`}
                    x={model.pts[i]!.x - w / 2}
                    y={0}
                    width={w}
                    height={HEIGHT}
                    fill="transparent"
                    onPress={() => setActive((a) => (a === i ? null : i))}
                  />
                );
              })}
            </Svg>
          ) : null}
        </View>
        <Text variant="caption" tone="muted">
          {t('salatAnalytics.mosqueTrendHint')}
        </Text>
      </Card>
    </View>
  );
}
