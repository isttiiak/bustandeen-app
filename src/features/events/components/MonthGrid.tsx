import { leadingBlanks, weekdayOrder } from '@bustandeen/core';
import { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useMoonOpen } from '@/features/hijri/store';
import { useLang } from '@/features/settings/langStore';
import { useTheme } from '@/theme/ThemeProvider';
import { pickedBox, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import {
  calendarEventsOf,
  eventKind,
  type DayEvent,
  type EventDay,
  type EventFilters,
  type GridKind,
} from '../data/source';
import {
  bengaliDate,
  civilLong,
  dayNumber,
  eventTitleWithKind,
  hijriDay,
  isMonthStart,
  weekdayName,
  type CalendarKind,
} from '../logic/text';
import { Mark } from './EventRows';

export interface MonthGridProps {
  days: readonly EventDay[];
  grid: GridKind;
  /** The other calendars shown under the main number. */
  others: readonly CalendarKind[];
  filters: EventFilters;
  /** The Hijri date is read out only when that calendar is on. */
  layers: readonly CalendarKind[];
  weekStart: number;
  weekend: readonly number[];
  today: string;
  selected: string;
  onSelect: (ymd: string) => void;
}

/** The month: seven columns, every calendar's number on each day, the weekend shaded, a mark per kind. */
export const MonthGrid = memo(function MonthGrid(p: MonthGridProps) {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  const theme = useTheme();
  const lang = useLang();
  const moon = useMoonOpen(p.today);
  const order = weekdayOrder(p.weekStart);
  const first = p.days[0];
  const lead = first ? leadingBlanks(first.weekday, p.weekStart) : 0;
  const cells: (EventDay | null)[] = [...Array<null>(lead).fill(null), ...p.days];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const label = (d: EventDay, events: readonly DayEvent[], weekend: boolean) =>
    [
      ...(d.ymd === p.today ? [t('calendar.today')] : []),
      civilLong(d.ymd, lang),
      ...(p.layers.includes('hijri') ? [hijriDay(d.hijri, lang, moon.namedOf(d.ymd))] : []),
      ...(p.layers.includes('bn') ? [bengaliDate(d.bengali)] : []),
      ...(weekend ? [t('calendar.kind.weekend')] : []),
      ...events.map((e) => eventTitleWithKind(e, d.ymd, moon.expected, t, lang)),
    ].join(', ');

  return (
    <View testID="month-grid">
      <View
        className="flex-row pb-1"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {order.map((w) => (
          <Text
            key={w}
            variant="caption"
            weight="bold"
            tight
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            tone="muted"
            // Gold is the Hijri number's colour, so the weekend takes the website's warm.
            style={p.weekend.includes(w) ? { color: theme.color('warm') } : undefined}
            className="flex-1 text-center"
          >
            {weekdayName(w, lang, 'short')}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} className="flex-row pb-0.5">
          {row.map((d, i) => {
            if (!d) return <View key={i} className="flex-1" />;
            const events = calendarEventsOf(d, p.filters);
            const kinds = [...new Set(events.map(eventKind))];
            const weekend = p.weekend.includes(d.weekday);
            const on = d.ymd === p.selected;
            const isToday = d.ymd === p.today;
            return (
              <PressableScale
                key={i}
                haptic="select"
                onPress={() => p.onSelect(d.ymd)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={label(d, events, weekend)}
                containerClassName="flex-1"
                className={`min-h-[62px] items-center rounded-control py-1 ${
                  on
                    ? pickedBox(true)
                    : `border ${isToday ? 'border-gold' : 'border-transparent'} ${weekend ? 'bg-warm/10' : ''}`
                }`}
                shadow={pickedShadow(on)}
              >
                <Text
                  weight="bold"
                  tight
                  tabular
                  tone={kinds.includes('holiday') ? 'danger' : 'ink'}
                  maxFontSizeMultiplier={1.3}
                >
                  {dayNumber(d, p.grid, lang, moon.namedOf(d.ymd))}
                </Text>
                {p.others.map((k) => (
                  <Text
                    key={k}
                    variant="caption"
                    weight={k === 'hijri' ? 'bold' : 'regular'}
                    tone={k === 'hijri' ? 'gold' : 'muted'}
                    tight
                    tabular
                    maxFontSizeMultiplier={1.3}
                    className={isMonthStart(d, k) ? 'rounded-full bg-gold/20 px-1.5' : ''}
                  >
                    {dayNumber(d, k, lang, moon.namedOf(d.ymd))}
                  </Text>
                ))}
                <View className="mt-0.5 h-2 flex-row items-center gap-[3px]">
                  {kinds.map((k) => (
                    <Mark key={k} type={k} size={7} />
                  ))}
                </View>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
});
