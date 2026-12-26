import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { eitherMonth, formatHijri, openNumbers } from '@/features/hijri/logic/format';
import { useMoonOpen } from '@/features/hijri/store';
import { useLang } from '@/features/settings/langStore';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { SectionTitle } from '@/ui/Layout';
import { useEntering, useReduceMotion } from '@/ui/motion';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { TodayRows, UpcomingRows } from '../components/EventRows';
import { CalendarSettingsSheet } from '../components/CalendarSettingsSheet';
import { MonthArch } from '../components/MonthArch';
import { YearLines, type YearLine } from '../components/YearLines';
import { HIJRI_ERA, HIJRI_MONTHS_AR, type SpecialDayId } from '../content/data';
import { addDays, hijriMonthOf, todayEvents, upcoming, withoutFasts } from '../data/source';
import { useCalendarCountry, useCalendarDays, useMaghribOn } from '../hooks/useCalendar';
import { useReviewLink } from '../hooks/useReviewLink';
import { useToday } from '../hooks/useToday';
import { useCalendarPrefs } from '../store';
import {
  bengaliDate,
  bengaliMonthYear,
  civil,
  civilLong,
  hijriDay,
  hijriMonthYear,
  sourceShort,
} from '../logic/text';
import { digits } from '@/lib/format';

// "Today's" (tasks EV-01, P7-12): what is special today, what is coming, and where today is in the year.

const SOON = 3;
/** No bottom edge: the tab bar below already keeps clear of the system bar. */
const EDGES = ['top', 'left', 'right'] as const;

function Block({ index, children }: { index: number; children: ReactNode }) {
  const entering = useEntering(index);
  // Reduced motion: the block is simply there.
  const reduce = useReduceMotion();
  return (
    <Animated.View entering={reduce ? undefined : entering} className="gap-3">
      {children}
    </Animated.View>
  );
}

export function EventsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const review = useReviewLink();
  // Two days: the Hijri date and Islamic events change at Maghrib, the rest at midnight (CLAUDE.md rule 5).
  const today = useToday(review);
  const { civil: ymd, islamic: islamicYmd } = today;
  const { country } = review;
  const dayOf = useCalendarDays();
  // Whose announcements the Hijri date follows; a dev link's country changes the holidays only.
  const hijriCountry = useCalendarCountry();
  const maghrib = useMaghribOn(ymd);
  const { layers, show } = useCalendarPrefs(country);
  const filters = useMemo(() => ({ country, show }), [country, show]);
  const [settings, setSettings] = useState(false);
  const hijriOn = layers.includes('hijri');

  const openCalendar = (d?: string) =>
    router.push({ pathname: '/calendar', params: { ...review.carry, ...(d ? { d } : null) } });
  const openSpecial = (id: SpecialDayId) =>
    router.push({ pathname: '/special-day/[id]', params: { ...review.carry, id, d: islamicYmd } });

  const header = (
    <View className="flex-row items-center justify-between gap-3">
      <Text variant="h1" className="flex-1">
        {t('app.tabEvents')}
      </Text>
      <IconButton
        icon="calendar"
        label={t('app.events.calendarButton')}
        onPress={() => openCalendar()}
      />
      <IconButton icon="sliders" label={t('calendar.settings')} onPress={() => setSettings(true)} />
    </View>
  );
  const sheet = (
    <CalendarSettingsSheet
      visible={settings}
      onClose={() => setSettings(false)}
      country={country}
    />
  );

  const moon = useMoonOpen(ymd);
  const open = moon.openOf(islamicYmd);
  const named = moon.namedOf(islamicYmd);
  const day = dayOf(ymd);
  const islamicDay = dayOf(islamicYmd);
  const all = todayEvents(dayOf, today, filters);
  const events = moon.noFast(islamicYmd) ? withoutFasts(all) : all;
  const next = upcoming(dayOf, today, filters).slice(0, SOON);
  const tomorrow = dayOf(addDays(ymd, 1));
  const afterMaghrib = islamicYmd > ymd;
  // A possible 30th is drawn as the last bead of Ramadan, and named as either day.
  const maybe30 = open === 'thirtieth';
  const monthDay = maybe30 ? addDays(islamicYmd, -1) : islamicYmd;
  const year = `${digits(islamicDay.hijri.year, lang)} ${HIJRI_ERA[lang]}`;
  const either = named && eitherMonth(named, lang);
  const hijriName = either ? `${either} ${year}` : hijriMonthYear(islamicDay.hijri, lang);
  const lines: Record<YearLine['kind'], YearLine> = {
    greg: {
      kind: 'greg',
      name: civil(ymd, lang, { month: 'long', year: 'numeric' }),
      month: Number(ymd.slice(5, 7)),
    },
    hijri: {
      kind: 'hijri',
      name: hijriName,
      month: dayOf(monthDay).hijri.month,
    },
    bn: { kind: 'bn', name: bengaliMonthYear(day.bengali), month: day.bengali.month },
  };

  return (
    <Screen scroll edges={EDGES}>
      {header}

      <Block index={0}>
        <MonthArch
          key={`${ymd}|${islamicYmd}`}
          today={maybe30 ? 30 : islamicDay.hijri.day}
          month={hijriOn ? hijriMonthOf(dayOf, monthDay, show.islamic) : null}
          dayNumber={
            hijriOn && named
              ? openNumbers(named, lang)
              : digits(hijriOn ? islamicDay.hijri.day : Number(ymd.slice(8)), lang)
          }
          monthYear={hijriOn ? hijriName : lines.greg.name}
          dateLabel={hijriOn && named ? formatHijri(islamicDay.hijri, lang, named) : null}
          monthArabic={
            hijriOn && !either ? (HIJRI_MONTHS_AR[islamicDay.hijri.month - 1] ?? null) : null
          }
          civilDate={hijriOn ? civilLong(ymd, lang) : civil(ymd, lang, { weekday: 'long' })}
          bengali={layers.includes('bn') ? bengaliDate(day.bengali) : null}
          source={hijriOn ? sourceShort(islamicDay, hijriCountry, t, lang) : null}
        />
      </Block>

      <Block index={1}>
        <SectionTitle>{t('calendar.today')}</SectionTitle>
        {open === 'maybeEid' ? (
          <Card className="flex-row items-start gap-3 p-4" testID="events-maybe-eid">
            <Icon name="moon" size={20} color="gold" />
            <Text className="flex-1">{t('ramadan.maybeEid')}</Text>
          </Card>
        ) : null}
        {events.length > 0 ? (
          <TodayRows ymd={islamicYmd} events={events} moon={moon} onOpen={openSpecial} />
        ) : open === 'maybeEid' ? null : (
          <Card className="flex-row items-center gap-3 p-4">
            <Icon name="moon" size={20} color="gold" />
            <Text tone="muted" className="flex-1">
              {t('app.events.none')}
            </Text>
          </Card>
        )}
      </Block>

      <Block index={2}>
        <SectionTitle>{t('calendar.comingUp')}</SectionTitle>
        {next.length > 0 ? (
          <UpcomingRows rows={next} moon={moon} onOpen={openCalendar} />
        ) : (
          <Card className="p-4">
            <Text tone="muted">{t('calendar.nothingSoon')}</Text>
          </Card>
        )}
        <Button
          label={t('app.events.calendarButton')}
          variant="secondary"
          icon="calendar"
          fill
          onPress={() => openCalendar()}
        />
      </Block>

      {hijriOn ? (
        <Block index={3}>
          <Card className="flex-row items-start gap-3 p-4">
            <Icon name="location" size={20} color="gold" />
            <View className="flex-1 gap-2">
              <View>
                <Text variant="small" weight="semibold">
                  {afterMaghrib
                    ? `${t('calendar.changedLabel')}: ${hijriDay(islamicDay.hijri, lang, open)}`
                    : `${t('calendar.changesLabel')}: ${hijriDay(tomorrow.hijri, lang, moon.namedOf(tomorrow.ymd))}`}
                </Text>
                <Text variant="small" tone="muted">
                  {maghrib
                    ? t(afterMaghrib ? 'calendar.changedAt' : 'calendar.changesAt', {
                        time: digits(maghrib, lang),
                      })
                    : t(afterMaghrib ? 'calendar.changedNoPlace' : 'calendar.changesNoPlace')}
                </Text>
              </View>
              {maghrib || afterMaghrib ? null : (
                <Button
                  label={t('app.events.choosePlace')}
                  variant="secondary"
                  fill
                  onPress={() => router.push('/place')}
                />
              )}
            </View>
          </Card>
        </Block>
      ) : null}

      <Block index={4}>
        <SectionTitle>{t('app.events.year')}</SectionTitle>
        <YearLines lines={layers.map((k) => lines[k])} />
        <Text variant="caption" tone="muted">
          {t('calendar.moonNote')}
        </Text>
      </Block>

      {sheet}
    </Screen>
  );
}
