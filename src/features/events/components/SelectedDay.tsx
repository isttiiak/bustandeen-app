import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useMoonOpen } from '@/features/hijri/store';
import { useLang } from '@/features/settings/langStore';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import type { SpecialDayId } from '../content/data';
import { addDays, eventsOf, withoutFasts, type EventDay, type EventFilters } from '../data/source';
import {
  bengaliDate,
  civil,
  civilLong,
  hijriDay,
  hijriFull,
  maghribNoteKey,
  sourceLong,
  type CalendarKind,
} from '../logic/text';
import { TodayRows } from './EventRows';

/** The chosen day: its dates, its events, and when its Hijri date began. */
export function SelectedDay({
  day,
  today,
  islamicToday,
  layers,
  filters,
  onOpen,
}: {
  day: EventDay;
  today: string;
  islamicToday: string;
  layers: readonly CalendarKind[];
  filters: EventFilters;
  onOpen: (id: SpecialDayId) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const moon = useMoonOpen(today);
  const open = moon.namedOf(day.ymd);
  const all = eventsOf(day, filters);
  const events = moon.noFast(day.ymd) ? withoutFasts(all) : all;
  const eve = civil(addDays(day.ymd, -1), lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  return (
    <View className="gap-3" accessibilityLiveRegion="polite">
      <Card className="gap-1 p-4">
        <Text variant="caption" tone="muted" weight="bold">
          {t(day.ymd === today ? 'calendar.today' : 'calendar.selected')}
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
                ? hijriFull(day.hijri, lang, open)
                : bengaliDate(day.bengali)}
          </Text>
        ))}
        {layers.includes('hijri') ? (
          <Text variant="small" tone="muted" className="pt-2">
            {`${t(maghribNoteKey(day.ymd, islamicToday), { date: hijriDay(day.hijri, lang, open), eve })} ${sourceLong(day, t, lang)}`}
          </Text>
        ) : null}
        {events.some((e) => e.type === 'holiday') ? (
          <Text variant="small" tone="muted">
            {t('calendar.holidaySource')}
          </Text>
        ) : null}
      </Card>
      {events.length > 0 ? (
        <TodayRows ymd={day.ymd} events={events} moon={moon} onOpen={onOpen} />
      ) : null}
    </View>
  );
}
