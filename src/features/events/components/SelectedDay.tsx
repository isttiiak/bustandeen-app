import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import type { SpecialDayId } from '../content/data';
import { addDays, eventsOf, type EventDay, type EventFilters } from '../data/source';
import {
  bengaliDate,
  civil,
  civilLong,
  hijriDay,
  hijriMonthYear,
  type CalendarKind,
} from '../logic/text';
import { digits } from '@/lib/format';
import { TodayRows } from './EventRows';

/** The chosen day: its dates, its events, and when its Hijri date began. */
export function SelectedDay({
  day,
  isToday,
  layers,
  filters,
  onOpen,
}: {
  day: EventDay;
  isToday: boolean;
  layers: readonly CalendarKind[];
  filters: EventFilters;
  onOpen: (id: SpecialDayId) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const events = eventsOf(day, filters);
  const eve = civil(addDays(day.ymd, -1), lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  return (
    <View className="gap-3" accessibilityLiveRegion="polite">
      <Card className="gap-1 p-4">
        <Text variant="caption" tone="muted" weight="bold">
          {t(isToday ? 'calendar.today' : 'calendar.selected')}
        </Text>
        {/* In the user's order of calendars. */}
        {layers.map((k, i) => (
          <Text
            key={k}
            variant={i === 0 ? 'title' : 'lead'}
            weight={i === 0 ? 'bold' : 'semibold'}
            tone={k === 'hijri' ? 'gold' : 'ink'}
          >
            {k === 'greg'
              ? civilLong(day.ymd, lang)
              : k === 'hijri'
                ? `${digits(day.hijri.day, lang)} ${hijriMonthYear(day.hijri, lang)}`
                : bengaliDate(day.bengali)}
          </Text>
        ))}
        {layers.includes('hijri') ? (
          <Text variant="small" tone="muted" className="pt-2">
            {`${t('calendar.maghribNote', { date: hijriDay(day.hijri, lang), eve })} ${t('calendar.srcNone')} (${t('app.events.sample')})`}
          </Text>
        ) : null}
        {events.some((e) => e.type === 'holiday') ? (
          <Text variant="small" tone="muted">
            {t('calendar.holidaySource')}
          </Text>
        ) : null}
      </Card>
      {events.length > 0 ? <TodayRows ymd={day.ymd} events={events} onOpen={onOpen} /> : null}
    </View>
  );
}
