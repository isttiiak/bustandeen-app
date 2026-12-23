import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { monthCells } from '@/features/salat/logic/calendar';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { FASTING_STATUSES, type FastingStatus } from '../types';

const DOT: Record<FastingStatus, string> = {
  completed: 'bg-data-good',
  intended: 'bg-info',
  broken: 'bg-danger',
};

interface DaysProps {
  /** Only the status is drawn. */
  logs: Readonly<Record<string, { status: FastingStatus } | undefined>>;
  selected: string;
  today: string;
  tomorrow: string;
  dayName: (date: string) => string;
  onPick: (date: string) => void;
  lang: Lang;
}

/** Six days back, today and tomorrow (web `FastingWeekStrip`). Eight 48 dp days do not fit a small phone side by
 *  side, so the row scrolls and opens at its end, on today and tomorrow. */
export function FastingWeekStrip({
  days,
  logs,
  selected,
  today,
  dayName,
  onPick,
  lang,
}: Omit<DaysProps, 'tomorrow'> & { days: readonly string[] }) {
  const { t } = useTranslation();
  const ref = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    ref.current?.scrollToEnd({ animated: false });
  }, [today]);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}
      contentContainerClassName="min-w-full gap-1.5"
      testID="fasting-week"
    >
      {days.map((d) => {
        const status = logs[d]?.status;
        const sel = d === selected;
        const letter = civil(d, lang, { weekday: 'narrow' });
        const n = digits(Number(d.slice(8)), lang);
        return (
          <PressableScale
            key={d}
            haptic="select"
            onPress={() => onPick(d)}
            accessibilityRole="button"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={t('fasting.selectDay', {
              short: `${letter} ${n}`,
              day: dayName(d),
            })}
            accessibilityHint={status ? t(`fasting.${status}`) : undefined}
            containerClassName="grow"
            className={`min-h-tap min-w-tap items-center gap-1 rounded-control border py-2 ${sel ? 'border-emerald bg-deep' : 'border-border/60 bg-deep/50'}`}
            testID={`fast-day-${d}`}
          >
            <Text variant="caption" weight="bold" tone={d === today ? 'emerald' : 'muted'} tight>
              {letter}
            </Text>
            <Text variant="small" weight="bold" tone={sel ? 'ink' : 'muted'} tight tabular>
              {n}
            </Text>
            <View className={`h-2 w-2 rounded-full ${status ? DOT[status] : 'bg-ink/15'}`} />
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

/** Any past day, today or tomorrow (web `FastingMonthCalendar`). */
export function FastingMonth({
  month,
  logs,
  selected,
  today,
  tomorrow,
  dayName,
  onMonth,
  onPick,
  lang,
}: DaysProps & { month: string; onMonth: (delta: 1 | -1) => void }) {
  const { t } = useTranslation();
  return (
    <Card className="gap-2 p-3" testID="fasting-month">
      <View className="flex-row items-center justify-between">
        <IconButton
          icon="chevron-start"
          label={t('fasting.previousMonth')}
          onPress={() => onMonth(-1)}
        />
        <Text weight="bold" accessibilityRole="header">
          {civil(`${month}-15`, lang, { month: 'long', year: 'numeric' })}
        </Text>
        <IconButton
          icon="chevron-end"
          label={t('fasting.nextMonth')}
          onPress={() => onMonth(1)}
          disabled={month >= tomorrow.slice(0, 7)}
        />
      </View>
      <View
        className="flex-row"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {[0, 1, 2, 3, 4, 5, 6].map((w) => (
          <Text key={w} variant="caption" weight="bold" tone="muted" className="flex-1 text-center">
            {civil(`2026-11-${29 - 7 + w}`, lang, { weekday: 'narrow' })}
          </Text>
        ))}
      </View>
      <View className="flex-row flex-wrap">
        {monthCells(month).map((d, i) => {
          if (!d) return <View key={`b${i}`} className="w-[14.28%]" />;
          const status = logs[d]?.status;
          const sel = d === selected;
          const open = d <= tomorrow;
          return (
            <View key={d} className="w-[14.28%] p-0.5">
              <PressableScale
                haptic="select"
                disabled={!open}
                onPress={() => onPick(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: sel, disabled: !open }}
                accessibilityLabel={[
                  t('fasting.selectDate', { date: dayName(d) }),
                  status ? t(`fasting.${status}`) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                className={`min-h-tap items-center justify-center gap-1 rounded-control border ${sel ? 'border-emerald bg-emerald/20' : d === today ? 'border-emerald/40' : 'border-transparent'}`}
              >
                <Text
                  variant="small"
                  weight="bold"
                  tone={d === today ? 'emerald' : 'ink'}
                  tight
                  tabular
                >
                  {digits(Number(d.slice(8)), lang)}
                </Text>
                <View
                  className={`h-1.5 w-1.5 rounded-full ${status ? DOT[status] : 'bg-transparent'}`}
                />
              </PressableScale>
            </View>
          );
        })}
      </View>
      <Text variant="caption" tone="muted">
        {t('fasting.calendarLegend')}
      </Text>
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        {FASTING_STATUSES.map((s) => (
          <View key={s} className="flex-row items-center gap-1.5">
            <View className={`h-2 w-2 rounded-full ${DOT[s]}`} />
            <Text variant="caption" tone="muted">
              {t(`fasting.${s}`)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
