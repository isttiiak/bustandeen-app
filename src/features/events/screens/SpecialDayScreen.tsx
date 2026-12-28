import { NIGHT_SPECIAL_DAYS } from '@bustandeen/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useMoonOpen } from '@/features/hijri/store';
import { useLang } from '@/features/settings/langStore';
import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, SectionTitle } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { Star8 } from '../components/Star8';
import { SPECIAL_DAY_NAMES, type SpecialDayId } from '../content/data';
import { addDays, daysBetween, inYearsShown, isSpecialOn, nextDayOf } from '../data/source';
import { useCalendarDays } from '../hooks/useCalendar';
import { useReviewLink } from '../hooks/useReviewLink';
import { useToday } from '../hooks/useToday';
import {
  bengaliDate,
  civil,
  civilLong,
  hijriDay,
  hijriFull,
  inDays,
  maghribNoteKey,
  sourceLong,
} from '../logic/text';
import { useCalendarPrefs } from '../store';

// A special day's page (task EV-04): its name and when it falls. What it means, what to do and the
// references come in once each is verified (EV-05, CLAUDE.md rule 3).

/** Days whose main act is fasting: a button opens the Fasting page (web `FASTING_DAY_IDS`). */
const FASTING_DAYS: ReadonlySet<SpecialDayId> = new Set([
  'fast_mon_thu',
  'ayyam_al_bid',
  'ashura',
  'arafah',
  'dhul_hijjah_first10',
]);

const isSpecialDay = (id: string | undefined): id is SpecialDayId =>
  !!id && Object.hasOwn(SPECIAL_DAY_NAMES, id);

export function SpecialDayScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const link = useReviewLink();
  // A special day is an Islamic day: it begins and ends at Maghrib (CLAUDE.md rule 5).
  const today = useToday(link).islamic;
  const { layers } = useCalendarPrefs(link.country);
  const dayOf = useCalendarDays();
  const moon = useMoonOpen(today);

  const header = (
    <View className="flex-row items-center gap-2">
      <IconButton
        icon="chevron-start"
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/events'))}
      />
      <Text tone="muted" className="flex-1">
        {t('app.tabEvents')}
      </Text>
    </View>
  );

  if (!isSpecialDay(id)) {
    return (
      <Screen scroll>
        {header}
        <EmptyState title={t('specialDays.notFound')} icon="calendar" />
      </Screen>
    );
  }

  const special = SPECIAL_DAY_NAMES[id];
  // The day the page was opened for; a link with no day, or a wrong one, shows the next time it falls.
  const asked = link.day && inYearsShown(link.day, today) ? dayOf(link.day) : null;
  const day =
    asked && isSpecialOn(asked, id)
      ? asked
      : nextDayOf(
          dayOf,
          id,
          today,
          (d) =>
            (id === 'fast_mon_thu' && moon.noFast(d)) ||
            // Core names the 9th with the 10th, for the fast beside it; the day itself is the 10th.
            (id === 'ashura' && dayOf(d).hijri.day === 9)
        );
  const open = day ? moon.namedOf(day.ymd) : null;
  const name =
    day && id === 'eid_fitr' && moon.expected(day.ymd)
      ? t('calendar.expectedName', { name: special.name[lang] })
      : special.name[lang];
  const night = NIGHT_SPECIAL_DAYS.has(id);
  const away = day ? daysBetween(today, day.ymd) : 0;
  const eve = day
    ? civil(addDays(day.ymd, -1), lang, { weekday: 'long', day: 'numeric', month: 'short' })
    : '';

  return (
    <Screen scroll>
      {header}

      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${name}, ${special.badge[lang]}`}
      >
        <ArchHero testID="special-day-arch">
          <View className="items-center gap-1 pb-2">
            <Star8 />
            <Text
              variant="caption"
              tone="heroGold"
              weight="bold"
              className="self-stretch text-center"
            >
              {special.badge[lang]}
            </Text>
            <Text
              variant="h1"
              tone="hero"
              tight
              fullWidth
              maxFontSizeMultiplier={1.15}
              className="self-stretch text-center"
            >
              {name}
            </Text>
            <Text
              variant="lead"
              tone="hero"
              className="self-stretch text-center"
              style={{ writingDirection: 'rtl' }}
              accessibilityLanguage="ar"
            >
              {special.arabic}
            </Text>
          </View>
        </ArchHero>
      </View>

      {FASTING_DAYS.has(id) && !(day && moon.noFast(day.ymd)) ? (
        <Button
          label={t('specialDays.trackFast')}
          icon="moon"
          onPress={() => router.push('/fasting')}
          fill
          testID="track-fast"
        />
      ) : null}

      <Card className="gap-1 p-4">
        <SectionTitle icon="calendar">{t('app.events.when')}</SectionTitle>
        {day ? (
          <>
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
            {/* A night comes the evening before its date, so next to it "Today" or "tomorrow" would mislead: the
                sentence below says when it begins. */}
            {away >= (night ? 2 : 0) ? (
              <Text tone="emerald" weight="semibold">
                {away === 0 ? t('calendar.today') : inDays(away, t, lang)}
              </Text>
            ) : null}
            {night || layers.includes('hijri') ? (
              <Text variant="small" tone="muted" className="pt-2">
                {night
                  ? t('calendar.nightNote', { eve })
                  : t(maghribNoteKey(day.ymd, today), {
                      date: hijriDay(day.hijri, lang, open),
                      eve,
                    })}
              </Text>
            ) : null}
            <Text variant="small" tone="muted">
              {sourceLong(day, t, lang)}
            </Text>
            <Text variant="small" tone="muted">
              {t('calendar.moonNote')}
            </Text>
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
