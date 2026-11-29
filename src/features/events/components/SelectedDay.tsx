import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { addDays, eventsOf, type EventDay } from '../data/source';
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
  country,
  onOpen,
}: {
  day: EventDay;
  isToday: boolean;
  layers: readonly CalendarKind[];
  country: string | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const events = eventsOf(day, country);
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
        <Text variant="title" weight="bold">
          {civilLong(day.ymd, lang)}
        </Text>
        <Text variant="lead" tone="gold" weight="semibold">
          {`${digits(day.hijri.day, lang)} ${hijriMonthYear(day.hijri, lang)}`}
        </Text>
        {layers.includes('bn') ? (
          <Text variant="small" tone="muted">
            {bengaliDate(day.bengali)}
          </Text>
        ) : null}
        <Text variant="small" tone="muted" className="pt-2">
          {`${t('calendar.maghribNote', { date: hijriDay(day.hijri, lang), eve })} ${t('calendar.srcNone')} (${t('app.events.sample')})`}
        </Text>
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
