import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { Flower } from '@/features/rayhanah/components/Flower';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { calendarWeeks, heatCell, monthStarts } from '../../logic/analyticsCharts';
import type { SalatDayCount } from '../../types';

import { ChartTitle, type InfoTopic } from './InfoSheet';

const CELL = 44;
const GAP = 4;

/**
 * The server's last 90 prayer dates as a heatmap, weeks left to right and days top to bottom, Friday first (the
 * website's SalatPrayerCalendar). A tap opens the day on the tracker. Cells are 48 dp to tap, so the weeks
 * scroll sideways, starting at today.
 */
export function PrayerHeatmap({
  days,
  flowers,
  today,
  dayLabels,
  lang,
  onInfo,
  onOpenDay,
}: {
  days: readonly SalatDayCount[];
  /** Her excused days, when she chose to see them here; empty otherwise and in discreet mode. */
  flowers: ReadonlySet<string>;
  today: string;
  /** Friday first. */
  dayLabels: readonly string[];
  lang: Lang;
  onInfo: (topic: InfoTopic) => void;
  onOpenDay: (date: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const weeks = calendarWeeks(days);
  const months = monthStarts(days);
  if (weeks.length === 0) return null;
  const cellStyle = (completed: number, logged: boolean) => {
    const h = heatCell(completed, logged);
    const c = theme.color(h.color);
    return {
      backgroundColor: withAlpha(c, h.fill),
      borderColor: withAlpha(c, Math.min(1, h.fill + 0.1)),
    };
  };
  return (
    <View className="gap-3" testID="prayer-heatmap">
      <ChartTitle
        title={t('salatAnalytics.prayerCalendar')}
        topic="prayerCalendar"
        onInfo={onInfo}
        icon={null}
        aside={t('salatAnalytics.lastDays', { count: digits(days.length, lang) })}
      />
      <Card className="gap-3 py-4 ps-4">
        <View className="flex-row">
          <View style={{ gap: GAP, paddingTop: 18 }} className="me-1">
            {dayLabels.map((d, i) => (
              <View key={i} style={{ height: CELL + 4 }} className="justify-center">
                <Text
                  variant="caption"
                  tone={i === 0 ? 'emerald' : 'muted'}
                  weight={i === 0 ? 'semibold' : 'regular'}
                >
                  {d}
                </Text>
              </View>
            ))}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            ref={(r) => r?.scrollToEnd({ animated: false })}
            contentContainerClassName="pe-4"
          >
            <View>
              <View className="flex-row" style={{ gap: GAP, height: 18 }}>
                {weeks.map((_, wi) => {
                  const m = months.find((x) => x.week === wi);
                  return (
                    <View key={wi} style={{ width: CELL + 4 }}>
                      {m ? (
                        <Text variant="caption" tone="muted" tight>
                          {civil(m.date, lang, { month: 'short' })}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
              <View className="flex-row" style={{ gap: GAP }}>
                {weeks.map((week, wi) => (
                  <View key={wi} style={{ gap: GAP }}>
                    {week.map((cell, di) => {
                      if (!cell)
                        return <View key={di} style={{ width: CELL + 4, height: CELL + 4 }} />;
                      const future = cell.date > today;
                      const isToday = cell.date === today;
                      const logged = cell.logged === true;
                      const flower = flowers.has(cell.date);
                      const date = civil(cell.date, lang, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                      });
                      return (
                        <PressableScale
                          key={di}
                          haptic="select"
                          disabled={future}
                          hitSlop={2}
                          onPress={() => onOpenDay(cell.date)}
                          accessibilityRole="button"
                          accessibilityState={{ disabled: future }}
                          accessibilityLabel={
                            flower
                              ? t('salatAnalytics.calendarTipExcused', { date })
                              : t('salatAnalytics.calendarTip', {
                                  date,
                                  completed: digits(logged ? cell.completed : 0, lang),
                                })
                          }
                          containerClassName={
                            isToday
                              ? 'rounded-lg border-2 border-emerald'
                              : 'rounded-lg border-2 border-transparent'
                          }
                          className="items-center justify-center rounded-md border"
                          testID={`heat-${cell.date}`}
                        >
                          <View
                            style={{
                              width: CELL - 2,
                              height: CELL - 2,
                              ...(flower ? {} : cellStyle(cell.completed, logged)),
                            }}
                            className={`items-center justify-center rounded-md border ${flower ? 'border-pink/40 bg-pink/15' : ''}`}
                          >
                            {flower ? (
                              <Flower size={20} />
                            ) : logged ? (
                              <Text variant="caption" weight="bold" tabular>
                                {digits(cell.completed, lang)}
                              </Text>
                            ) : null}
                          </View>
                        </PressableScale>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>
        <View className="flex-row flex-wrap items-center gap-1.5 pe-4">
          <Text variant="caption" tone="muted">
            {t('salatAnalytics.less')}
          </Text>
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <View
              key={k}
              style={{ width: 22, height: 22, ...cellStyle(k, true) }}
              className="items-center justify-center rounded border"
            >
              <Text variant="caption" weight="bold" tight>
                {digits(k, lang)}
              </Text>
            </View>
          ))}
          <Text variant="caption" tone="muted">
            {t('salatAnalytics.more')}
          </Text>
          <Text variant="caption" tone="muted">
            {t('salatAnalytics.prayersPerDay')}
          </Text>
          {days.some((d) => flowers.has(d.date)) ? (
            <View className="flex-row items-center gap-1.5" testID="heat-legend-flower">
              <Flower size={18} />
              <Text variant="caption" tone="muted">
                {t('salatTracker.excusedPrayer')}
              </Text>
            </View>
          ) : null}
        </View>
      </Card>
    </View>
  );
}

/** `rgb(r, g, b)` with an alpha, for a theme colour drawn faint. */
const withAlpha = (rgb: string, a: number) => rgb.replace('rgb(', 'rgba(').replace(')', `, ${a})`);
