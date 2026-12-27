import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { DOT_CLASS, dayDot } from '../logic/calendar';
import type { SalatDayCount } from '../types';

/** The last seven prayer dates with a dot each (the website's SalatWeekStrip), and the month calendar's toggle. */
export function WeekStrip({
  days,
  excused,
  known,
  selected,
  today,
  calendarOpen,
  weekday,
  dayNumber,
  num,
  monthLetter,
  dayName,
  onPick,
  onCalendar,
}: {
  days: readonly SalatDayCount[];
  /** Rayhanah days: a flower-coloured dot, never a missed one. Empty in discreet mode. */
  excused: ReadonlySet<string>;
  /** Her days are known. Before that a past day says nothing: it could be one of them. */
  known: boolean;
  selected: string;
  today: string;
  calendarOpen: boolean;
  /** The narrow weekday of a date ("T"). */
  weekday: (date: string) => string;
  /** The day of the month, in the person's digits. */
  dayNumber: (date: string) => string;
  /** A number in the person's digits. */
  num: (n: number) => string;
  /** The narrow month of the date on screen. */
  monthLetter: string;
  /** "Today", "Yesterday" or the date, for the screen reader. */
  dayName: (date: string) => string;
  onPick: (date: string) => void;
  onCalendar: () => void;
}) {
  const { t } = useTranslation();
  if (days.length === 0) return null;
  return (
    <View className="flex-row items-stretch gap-1" testID="week-strip">
      {days.map((d) => {
        const isSel = d.date === selected;
        const future = d.date > today;
        const silent = future || (!known && d.date !== today);
        const short = `${weekday(d.date)} ${dayNumber(d.date)}`;
        return (
          <PressableScale
            key={d.date}
            haptic="select"
            onPress={() => onPick(d.date)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSel }}
            accessibilityLabel={t('salatTracker.selectDay', { short, day: dayName(d.date) })}
            accessibilityHint={
              silent
                ? undefined
                : excused.has(d.date)
                  ? t('salatTracker.excusedPrayer')
                  : t('salatTracker.prayedOfFive', { done: num(d.completed), total: num(5) })
            }
            containerClassName="min-w-0 flex-1"
            className={`min-h-[48px] items-center gap-1 rounded-control border py-2 ${isSel ? 'border-emerald/50 bg-deep' : 'border-border/60 bg-deep/50'}`}
            testID={`week-day-${d.date}`}
          >
            <Text
              variant="caption"
              weight="bold"
              tone={d.date === today ? 'emerald' : 'faint'}
              tight
            >
              {weekday(d.date)}
            </Text>
            <Text variant="small" weight="bold" tone={isSel ? 'ink' : 'muted'} tight tabular>
              {dayNumber(d.date)}
            </Text>
            <View
              className={`h-2 w-2 rounded-full ${silent ? 'bg-ink/15' : excused.has(d.date) ? 'bg-pink' : DOT_CLASS[dayDot(d.completed)]}`}
            />
          </PressableScale>
        );
      })}
      <PressableScale
        haptic="select"
        onPress={onCalendar}
        accessibilityRole="button"
        accessibilityState={{ expanded: calendarOpen }}
        accessibilityLabel={t('salatTracker.openCalendar')}
        className={`min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-control border px-2 ${calendarOpen ? 'border-emerald/50 bg-emerald/15' : 'border-border/60 bg-deep/50'}`}
        testID="open-calendar"
      >
        <Icon name="calendar" size={16} color={calendarOpen ? 'emerald' : 'ink'} />
        <Text variant="caption" weight="bold" tone={calendarOpen ? 'emerald' : 'muted'} tight>
          {monthLetter}
        </Text>
      </PressableScale>
    </View>
  );
}
