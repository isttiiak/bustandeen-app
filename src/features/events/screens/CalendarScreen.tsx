import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View, type ScrollViewInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInLeft, FadeInRight } from 'react-native-reanimated';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { haptic } from '@/ui/haptics';
import { Chip, Segmented } from '@/ui/Inputs';
import { SectionTitle } from '@/ui/Layout';
import { duration, useReduceMotion } from '@/ui/motion';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { Mark, UpcomingRows } from '../components/EventRows';
import { CalendarSettingsSheet } from '../components/CalendarSettingsSheet';
import { MonthGrid } from '../components/MonthGrid';
import { SelectedDay } from '../components/SelectedDay';
import {
  calendarEventsOf,
  dayOf,
  daysBetween,
  hasHolidays,
  hasNationalDays,
  listedEventsOf,
  missingHolidayYears,
  monthDays,
  stepMonth,
  todayFor,
  type DayEvent,
  type EventDay,
  type GridKind,
  type UpcomingEvent,
} from '../data/source';
import type { SpecialDayId } from '../content/data';
import { useReviewLink } from '../hooks/useReviewLink';
import { useToday } from '../hooks/useToday';
import { monthSpan, monthTitle } from '../logic/text';
import { calendarStore, useCalendarPrefs } from '../store';

// The Bustandeen calendar's month (task EV-02): one month in the English or Hijri calendar, the chosen day
// and what falls in this month and the next three. Sample days until core is synced.

const LATER_MONTHS = 3;

/** A link to another day, while the page is open, starts again on that day. */
export function CalendarScreen() {
  const link = useReviewLink();
  return <CalendarBody key={`${link.day}|${link.now}|${link.country}`} link={link} />;
}

function CalendarBody({ link }: { link: ReturnType<typeof useReviewLink> }) {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const reduce = useReduceMotion();
  const scroll = useRef<ScrollViewInstance>(null);
  const { country } = link;
  // The grid marks the calendar date; each event counts down from its own day (CLAUDE.md rule 5).
  const todays = useToday(link);
  const today = todays.civil;

  // A link may ask for any day; one outside the years shown opens today.
  const [start] = useState(() => {
    const year = Number(today.slice(0, 4));
    const asked = link.day && Math.abs(Number(link.day.slice(0, 4)) - year) <= 1 ? link.day : null;
    return asked && dayOf(asked) ? asked : today;
  });
  const [anchor, setAnchor] = useState(start);
  const [selected, setSelected] = useState(start);
  const prefs = useCalendarPrefs(country);
  const { grid, gridKinds, layers, show } = prefs;
  const filters = useMemo(() => ({ country, show }), [country, show]);
  const [settings, setSettings] = useState(false);
  // Which way the month last moved, for the slide.
  const [moved, setMoved] = useState<-1 | 0 | 1>(0);

  // The other calendars, in the user's order.
  const others = useMemo(() => layers.filter((k) => k !== grid), [layers, grid]);
  const days = useMemo(() => monthDays(anchor, grid), [anchor, grid]);
  const prev = stepMonth(anchor, grid, -1, today);
  const next = stepMonth(anchor, grid, 1, today);

  const go = (step: -1 | 1) => {
    const to = step === 1 ? next : prev;
    if (!to) return;
    haptic('select');
    setMoved(step);
    setAnchor(to);
  };
  const pick = useCallback((ymd: string) => {
    setMoved(0);
    setSelected(ymd);
    setAnchor(ymd);
    scroll.current?.scrollTo({ y: 0, animated: true });
  }, []);
  const changeGrid = (kind: GridKind) => {
    setMoved(0);
    calendarStore.update({ grid: kind });
  };
  const openSpecial = (id: SpecialDayId) =>
    router.push({ pathname: '/special-day/[id]', params: { ...link.carry, id, d: selected } });

  // Swiping follows the reading direction; a mostly vertical drag still scrolls the page.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .failOffsetY([-14, 14])
    .onEnd((e) => {
      if (Math.abs(e.translationX) < 48 && Math.abs(e.velocityX) < 500) return;
      go(e.translationX < 0 === !I18nManager.isRTL ? 1 : -1);
    });

  const header = (
    <View className="flex-row items-center gap-2">
      <IconButton
        icon="chevron-start"
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/events'))}
      />
      <Text variant="title" display weight="bold" className="flex-1">
        {t('calendar.title')}
      </Text>
      <IconButton icon="sliders" label={t('calendar.settings')} onPress={() => setSettings(true)} />
    </View>
  );

  const first = days[0];
  const day = dayOf(selected);
  if (!first || !day) {
    return (
      <Screen scroll>
        {header}
        <Text tone="muted">{t('app.events.outside')}</Text>
      </Screen>
    );
  }

  const row = (d: EventDay, event: DayEvent): UpcomingEvent => ({
    ymd: d.ymd,
    hijri: d.hijri,
    daysAway: 0,
    event,
  });
  const thisMonth = days.flatMap((d) => calendarEventsOf(d, filters).map((e) => row(d, e)));
  const later: { key: string; title: string; rows: UpcomingEvent[] }[] = [];
  for (let m: string | null = next, i = 0; m && i < LATER_MONTHS; i++) {
    const md = monthDays(m, grid);
    const head = md[0]!;
    later.push({
      key: head.ymd,
      title: monthTitle(head, grid, lang),
      rows: md.flatMap((d) =>
        listedEventsOf(d, filters).map((e) => ({
          ...row(d, e),
          daysAway: daysBetween(todayFor(e.type, todays), d.ymd),
        }))
      ),
    });
    m = stepMonth(m, grid, 1, today);
  }
  const laterShown = later.filter((g) => g.rows.length > 0);
  const missing = show.holiday ? missingHolidayYears(days, country) : [];
  const entering = reduce
    ? FadeIn.duration(duration.fast)
    : moved === 0
      ? FadeIn.duration(duration.fast)
      : ((moved === 1) === !I18nManager.isRTL ? FadeInRight : FadeInLeft).duration(duration.base);
  const legend: DayEvent['type'][] = [
    ...(show.islamic ? (['islamic'] as const) : []),
    ...(show.holiday && hasHolidays(country) ? (['holiday'] as const) : []),
    ...(show.national && hasNationalDays(country) ? (['national'] as const) : []),
  ];

  // "No holidays" is said only when holidays are listed; with nothing listed the lists are left out.
  const special = legend.includes('islamic') || legend.includes('national');
  const empty = legend.includes('holiday')
    ? special
      ? (['calendar.noneThisMonth', 'calendar.noneLater'] as const)
      : (['calendar.noneHolidays', 'calendar.noneLaterHolidays'] as const)
    : (['calendar.noneSpecial', 'calendar.noneLaterSpecial'] as const);

  return (
    <Screen scroll scrollRef={scroll}>
      {header}

      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          {gridKinds.length > 1 ? (
            <Segmented
              options={gridKinds.map((k) => ({ value: k, label: t(`calendar.cal.${k}`) }))}
              value={grid}
              onChange={changeGrid}
            />
          ) : null}
        </View>
        <Chip label={t('calendar.today')} onPress={() => pick(today)} />
      </View>

      <View className="flex-row items-center gap-1">
        <IconButton
          icon="chevron-start"
          label={t('calendar.prev')}
          onPress={() => go(-1)}
          disabled={!prev}
        />
        <View
          className="flex-1"
          accessible
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          <Text variant="title" display weight="bold" className="self-stretch text-center">
            {monthTitle(first, grid, lang)}
          </Text>
          {others.map((k) => (
            <Text
              key={k}
              variant="caption"
              weight="semibold"
              tone={k === 'hijri' ? 'gold' : 'muted'}
              className="self-stretch text-center"
            >
              {monthSpan(days, k, lang)}
            </Text>
          ))}
        </View>
        <IconButton
          icon="chevron-end"
          label={t('calendar.next')}
          onPress={() => go(1)}
          disabled={!next}
        />
      </View>

      <GestureDetector gesture={swipe}>
        <View className="-mx-2.5 overflow-hidden">
          <Animated.View key={`${grid}-${first.ymd}`} entering={entering}>
            <MonthGrid
              days={days}
              grid={grid}
              others={others}
              filters={filters}
              layers={layers}
              weekStart={prefs.weekStart}
              weekend={prefs.weekend}
              today={today}
              selected={selected}
              onSelect={setSelected}
            />
          </Animated.View>
        </View>
      </GestureDetector>

      <View className="flex-row flex-wrap justify-center gap-x-4 gap-y-1">
        {legend.map((k) => (
          <View key={k} className="flex-row items-center gap-1.5">
            <Mark type={k} />
            <Text variant="caption" tone="muted">
              {t(`calendar.kind.${k}`)}
            </Text>
          </View>
        ))}
        {prefs.weekend.length > 0 ? (
          <View className="flex-row items-center gap-1.5">
            <View className="h-3 w-3 rounded-[3px] border border-warm bg-warm/20" />
            <Text variant="caption" tone="muted">
              {t('calendar.kind.weekend')}
            </Text>
          </View>
        ) : null}
      </View>

      <SelectedDay
        day={day}
        isToday={selected === today}
        layers={layers}
        filters={filters}
        onOpen={openSpecial}
      />

      <View className="gap-1">
        {missing.length > 0 ? (
          <Text variant="caption" tone="muted">
            {t('calendar.holidaysMissing', {
              years: missing.map((y) => digits(y, lang)).join(', '),
            })}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('calendar.moonNote')}
        </Text>
      </View>

      {legend.length > 0 ? (
        <View className="gap-3">
          <SectionTitle>{t('calendar.thisMonth')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('calendar.thisMonthSub', { month: monthTitle(first, grid, lang) })}
          </Text>
          {thisMonth.length > 0 ? (
            <UpcomingRows rows={thisMonth} onOpen={pick} />
          ) : (
            <Card className="p-4">
              <Text tone="muted">{t(empty[0])}</Text>
            </Card>
          )}
        </View>
      ) : null}

      {legend.length > 0 && later.length > 0 ? (
        <View className="gap-3">
          <SectionTitle>{t('calendar.nextMonths')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('calendar.nextMonthsSub')}
          </Text>
          {laterShown.length > 0 ? (
            laterShown.map((g) => (
              <View key={g.key} className="gap-2">
                <Text variant="small" tone="gold" weight="bold" accessibilityRole="header">
                  {g.title}
                </Text>
                <UpcomingRows rows={g.rows} onOpen={pick} />
              </View>
            ))
          ) : (
            <Card className="p-4">
              <Text tone="muted">{t(empty[1])}</Text>
            </Card>
          )}
        </View>
      ) : null}

      <CalendarSettingsSheet
        visible={settings}
        onClose={() => setSettings(false)}
        country={country}
      />
    </Screen>
  );
}
