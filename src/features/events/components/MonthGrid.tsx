import { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { useTheme } from '@/theme/ThemeProvider';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import {
  addDays,
  calendarEventsOf,
  weekdayOf,
  weekOf,
  type DayEvent,
  type EventDay,
  type GridKind,
} from '../data/source';
import {
  bengaliDate,
  civil,
  civilLong,
  dayNumber,
  eventName,
  hijriDay,
  isMonthStart,
  type CalendarKind,
} from '../logic/text';
import { Mark } from './EventRows';

export interface MonthGridProps {
  days: readonly EventDay[];
  grid: GridKind;
  /** The other calendars shown under the main number. */
  others: readonly CalendarKind[];
  country: string | null;
  today: string;
  selected: string;
  onSelect: (ymd: string) => void;
}

// A Sunday, so weekday w is this plus w days.
const SUNDAY = '2026-11-29';

/** The month: seven columns, every calendar's number on each day, the weekend shaded, a mark per kind. */
export const MonthGrid = memo(function MonthGrid(p: MonthGridProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const lang = useLang();
  const week = weekOf(p.country);
  const order = Array.from({ length: 7 }, (_, i) => (i + week.weekStart) % 7);
  const first = p.days[0];
  const lead = first ? (weekdayOf(first.ymd) - week.weekStart + 7) % 7 : 0;
  const cells: (EventDay | null)[] = [...Array<null>(lead).fill(null), ...p.days];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const label = (d: EventDay, events: readonly DayEvent[], weekend: boolean) =>
    [
      ...(d.ymd === p.today ? [t('calendar.today')] : []),
      civilLong(d.ymd, lang),
      hijriDay(d.hijri, lang),
      ...(p.others.includes('bn') ? [bengaliDate(d.bengali)] : []),
      ...(weekend ? [t('calendar.kind.weekend')] : []),
      ...events.map((e) => eventName(e, lang)),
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
            style={week.weekend.includes(w) ? { color: theme.color('warm') } : undefined}
            className="flex-1 text-center"
          >
            {civil(addDays(SUNDAY, w), lang, { weekday: 'short' })}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} className="flex-row pb-0.5">
          {row.map((d, i) => {
            if (!d) return <View key={i} className="flex-1" />;
            const events = calendarEventsOf(d, p.country);
            const kinds = [...new Set(events.map((e) => e.type))];
            const weekend = week.weekend.includes(weekdayOf(d.ymd));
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
                className={`min-h-[62px] items-center rounded-control border-2 py-1 ${
                  on
                    ? 'border-emerald bg-emerald/20'
                    : `${isToday ? 'border-gold' : 'border-transparent'} ${weekend ? 'bg-warm/10' : ''}`
                }`}
              >
                <Text
                  weight="bold"
                  tight
                  tabular
                  tone={kinds.includes('holiday') ? 'danger' : 'ink'}
                  maxFontSizeMultiplier={1.3}
                >
                  {dayNumber(d, p.grid, lang)}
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
                    {dayNumber(d, k, lang)}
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
