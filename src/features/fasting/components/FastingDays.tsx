import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { monthCells } from '@/features/salat/logic/calendar';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { DayWheel } from '@/ui/DayWheel';
import { dayBox, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { FASTING_STATUSES, type FastingStatus } from '../types';

const DOT: Record<FastingStatus, string> = {
  completed: 'bg-data-good',
  intended: 'bg-info',
  broken: 'bg-danger',
};

/** The days shown after tomorrow, enough for a wide screen. */
const AHEAD = [2, 3, 4, 5, 6];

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

/** The fast dates of a year back up to tomorrow, on the same wheel as the Salat page (owner, 2026-12-30; the website shows six
 *  days back, today and tomorrow). */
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
  return (
    <DayWheel
      dates={days}
      ahead={AHEAD.map((n) => addDays(today, n))}
      selected={selected}
      today={today}
      onPick={onPick}
      testID="fasting-week"
      dayTestID={(d) => `fast-day-${d}`}
      day={(d) => {
        const status = logs[d]?.status;
        const letter = civil(d, lang, { weekday: 'narrow' });
        const number = digits(Number(d.slice(8)), lang);
        return {
          top: d === today ? t('common.today') : letter,
          number,
          dot: status ? DOT[status] : 'bg-ink/15',
          label: t('fasting.selectDay', { short: `${letter} ${number}`, day: dayName(d) }),
          hint: status ? t(`fasting.${status}`) : undefined,
        };
      }}
    />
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
  const pickedShadow = usePickedShadow();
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
                className={`min-h-tap items-center justify-center gap-1 rounded-control ${dayBox(sel, d === today)}`}
                shadow={pickedShadow(sel)}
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
