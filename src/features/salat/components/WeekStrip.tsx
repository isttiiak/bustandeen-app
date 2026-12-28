import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from 'react-native';

import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { beforeCounting, DOT_CLASS, dayDot } from '../logic/calendar';
import type { SalatDayCount } from '../types';

/** One day with the gap after it. */
const STEP = 54;
const DAY: ViewStyle = { width: STEP, paddingEnd: 6 };

/**
 * The prayer dates up to today with a dot each, and the month calendar's toggle. The website shows seven; here the row
 * scrolls back as far as the calendar does, with a faint tick a day (owner's phone test, 2026-12-28), and takes the place of
 * the arrows in the arch. It opens on today: the list is inverted, so it never has to jump to its end.
 */
export function WeekStrip({
  days,
  excused,
  known,
  since,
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
  /** Oldest first. */
  days: readonly SalatDayCount[];
  /** Rayhanah days: a flower-coloured dot, never a missed one. Empty in discreet mode. */
  excused: ReadonlySet<string>;
  /** Her days are known. Before that a past day says nothing: it could be one of them. */
  known: boolean;
  /** The day counting began, or null while that is not known. */
  since: string | null;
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
  /** Without it there is no calendar (a guest has no counts to show). */
  onCalendar?: () => void;
}) {
  const { t } = useTranslation();
  const reduce = useReduceMotion();
  const list = useRef<FlatList<SalatDayCount>>(null);
  const newestFirst = [...days].reverse();
  const index = newestFirst.findIndex((d) => d.date === selected);

  // A day opened from the calendar or a kaza date comes into sight, in the middle where it can.
  const shown = useRef(index);
  useEffect(() => {
    if (index < 0 || index === shown.current) return;
    shown.current = index;
    list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: !reduce });
  }, [index, reduce]);

  /** A tick for each day that goes by under the finger, none when the row moves by itself. */
  const byHand = useRef(false);
  const passed = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = Math.round(e.nativeEvent.contentOffset.x / STEP);
    if (at === passed.current) return;
    passed.current = at;
    if (byHand.current) haptic('scroll');
  };

  if (days.length === 0) return null;
  return (
    <View className="flex-row items-stretch gap-1.5" testID="week-strip">
      <FlatList
        ref={list}
        className="flex-1"
        horizontal
        inverted
        data={newestFirst}
        keyExtractor={(d) => d.date}
        getItemLayout={(_, i) => ({ length: STEP, offset: STEP * i, index: i })}
        initialNumToRender={10}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={() => void (byHand.current = true)}
        onMomentumScrollEnd={() => void (byHand.current = false)}
        renderItem={({ item: d }) => {
          const isSel = d.date === selected;
          const future = d.date > today;
          const silent =
            future ||
            (d.date !== today &&
              (!known || (!excused.has(d.date) && beforeCounting(d.date, d.completed, since))));
          const short = `${weekday(d.date)} ${dayNumber(d.date)}`;
          return (
            <View style={DAY}>
              <PressableScale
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
                className={`min-h-[56px] items-center gap-1 rounded-control border py-2 ${isSel ? 'border-emerald bg-emerald/15' : 'border-border/60 bg-deep'}`}
                testID={`week-day-${d.date}`}
              >
                <Text
                  variant="caption"
                  weight="bold"
                  tone={d.date === today ? 'emerald' : 'muted'}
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
            </View>
          );
        }}
      />
      {onCalendar ? (
        <PressableScale
          haptic="select"
          onPress={onCalendar}
          accessibilityRole="button"
          accessibilityState={{ expanded: calendarOpen }}
          accessibilityLabel={t('salatTracker.openCalendar')}
          className={`min-h-[56px] min-w-[48px] flex-1 items-center justify-center gap-1 rounded-control border px-2 ${calendarOpen ? 'border-emerald/50 bg-emerald/15' : 'border-border/60 bg-deep'}`}
          testID="open-calendar"
        >
          <Icon name="calendar" size={16} color={calendarOpen ? 'emerald' : 'ink'} />
          <Text variant="caption" weight="bold" tone={calendarOpen ? 'emerald' : 'muted'} tight>
            {monthLetter}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
