import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { civil } from '@/features/events/logic/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Chip } from '@/ui/Inputs';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { PERIODS, monthOpen, type MonthSel, type Period } from '../../logic/analytics';

const ymd = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}-15`;

/** The period chips and the month button (the website's SalatAnalyticsControls). */
export function AnalyticsControls({
  days,
  month,
  pickerOpen,
  lang,
  onPeriod,
  onTogglePicker,
}: {
  days: number;
  month: MonthSel | null;
  pickerOpen: boolean;
  lang: Lang;
  onPeriod: (days: Period) => void;
  onTogglePicker: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row flex-wrap items-center gap-2" testID="analytics-periods">
      {PERIODS.map((p) => (
        <Chip
          key={p}
          label={t(`salatAnalytics.period${p}`)}
          selected={!month && days === p}
          onPress={() => onPeriod(p)}
          testID={`period-${p}`}
        />
      ))}
      <Chip
        label={
          month
            ? civil(ymd(month.year, month.month), lang, { month: 'short', year: 'numeric' })
            : t('salatAnalytics.monthPicker')
        }
        selected={!!month || pickerOpen}
        onPress={onTogglePicker}
        testID="period-month"
      />
    </View>
  );
}

/** The month picker panel: a year and its twelve months; months not yet begun cannot be picked. */
export function MonthPicker({
  year,
  selected,
  today,
  lang,
  onYear,
  onPick,
}: {
  year: number;
  selected: MonthSel | null;
  today: string;
  lang: Lang;
  onYear: (delta: 1 | -1) => void;
  onPick: (month: MonthSel) => void;
}) {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  return (
    <Animated.View
      entering={reduce ? undefined : FadeIn.duration(200)}
      className="gap-3 rounded-card border border-emerald/30 bg-deep p-3"
      testID="month-picker"
    >
      <View className="flex-row items-center justify-between">
        <IconButton
          icon="chevron-start"
          label={t('salatTracker.prevMonth')}
          onPress={() => onYear(-1)}
        />
        <Text weight="bold" tabular accessibilityRole="header">
          {digits(year, lang)}
        </Text>
        <IconButton
          icon="chevron-end"
          label={t('salatTracker.nextMonth')}
          onPress={() => onYear(1)}
          disabled={year >= Number(today.slice(0, 4))}
        />
      </View>
      <View className="flex-row flex-wrap">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
          const open = monthOpen(year, m, today);
          const on = selected?.year === year && selected.month === m;
          return (
            <View key={m} className="w-1/4 p-1">
              <PressableScale
                haptic="select"
                disabled={!open}
                onPress={() => onPick({ year, month: m })}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: !open }}
                accessibilityLabel={civil(ymd(year, m), lang, { month: 'long', year: 'numeric' })}
                className={`min-h-[48px] items-center justify-center rounded-control ${on ? 'bg-emerald-dim' : ''} ${open ? '' : 'opacity-40'}`}
                testID={`pick-month-${m}`}
              >
                <Text variant="small" weight="bold" tone={on ? 'onColor' : 'muted'} tight>
                  {civil(ymd(year, m), lang, { month: 'short' })}
                </Text>
              </PressableScale>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}
