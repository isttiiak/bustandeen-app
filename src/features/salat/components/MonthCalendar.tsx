import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Flower } from '@/features/rayhanah/components/Flower';
import { IconButton } from '@/ui/Button';
import { useReduceMotion } from '@/ui/motion';
import { dayBox, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { useElevation } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { beforeCounting, DOT_CLASS, canOpenDay, dayDot, monthCells } from '../logic/calendar';

/**
 * The month calendar (the website's SalatMonthCalendar): a dot per day the server counted (its last 90 prayer
 * dates), a tap opens that day. Days after today or before the salat start cannot be opened.
 */
export function MonthCalendar({
  month,
  title,
  weekdays,
  counts,
  excused,
  since,
  selected,
  today,
  start,
  dayNumber,
  dayName,
  onMonth,
  onPick,
}: {
  /** YYYY-MM. */
  month: string;
  /** "December 2026", already formatted. */
  title: string;
  /** Seven narrow weekday names, Sunday first. */
  weekdays: readonly string[];
  counts: Map<string, number>;
  /** Rayhanah days: her flower, never a missed one. Empty in discreet mode. */
  excused: ReadonlySet<string>;
  /** The day counting began, or null while that is not known. */
  since: string | null;
  selected: string;
  today: string;
  start: string | null;
  dayNumber: (date: string) => string;
  dayName: (date: string) => string;
  onMonth: (delta: 1 | -1) => void;
  onPick: (date: string) => void;
}) {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const { card } = useElevation();
  const pickedShadow = usePickedShadow();
  const atLatest = month >= today.slice(0, 7);
  return (
    <Animated.View
      entering={reduce ? undefined : FadeIn.duration(200)}
      className="gap-2 rounded-card border border-border bg-deep p-3"
      style={card}
      testID="month-calendar"
    >
      <View className="flex-row items-center justify-between">
        <IconButton
          icon="chevron-start"
          label={t('salatTracker.prevMonth')}
          onPress={() => onMonth(-1)}
        />
        <Text weight="bold" accessibilityRole="header">
          {title}
        </Text>
        <IconButton
          icon="chevron-end"
          label={t('salatTracker.nextMonth')}
          onPress={() => onMonth(1)}
          disabled={atLatest}
        />
      </View>
      <View className="flex-row">
        {weekdays.map((w, i) => (
          <Text
            key={i}
            variant="caption"
            weight="bold"
            tone="muted"
            className="flex-1 text-center"
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {w}
          </Text>
        ))}
      </View>
      <View className="flex-row flex-wrap">
        {monthCells(month).map((date, i) => {
          if (!date) return <View key={`b${i}`} className="w-[14.28%]" />;
          const open = canOpenDay(date, today, start);
          const count = counts.get(date);
          const isSel = date === selected;
          const isToday = date === today;
          return (
            <View key={date} className="w-[14.28%] p-0.5">
              <PressableScale
                haptic="select"
                disabled={!open}
                onPress={() => onPick(date)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel, disabled: !open }}
                accessibilityLabel={
                  excused.has(date)
                    ? `${dayName(date)}, ${t('salatTracker.excusedPrayer')}`
                    : dayName(date)
                }
                className={`min-h-[48px] items-center justify-center gap-0.5 rounded-control ${dayBox(isSel, isToday)} ${open ? '' : 'opacity-20'}`}
                shadow={pickedShadow(isSel)}
                testID={`calendar-day-${date}`}
              >
                <Text
                  variant="small"
                  weight="bold"
                  tone={isToday ? 'emerald' : isSel ? 'ink' : 'muted'}
                  tight
                  tabular
                >
                  {dayNumber(date)}
                </Text>
                {excused.has(date) && open ? (
                  // In the place of a dot, so the numbers of the week stay in one line.
                  <View
                    className="top-[3px] h-1 w-1 items-center justify-center"
                    testID={`calendar-flower-${date}`}
                  >
                    <Flower size={22} />
                  </View>
                ) : count != null && open && (isToday || !beforeCounting(date, count, since)) ? (
                  <View className={`h-1 w-1 rounded-full ${DOT_CLASS[dayDot(count)]}`} />
                ) : null}
              </PressableScale>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}
