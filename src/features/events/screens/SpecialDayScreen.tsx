import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, SectionTitle } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { Star8 } from '../components/Star8';
import { SPECIAL_DAY_NAMES, type SpecialDayId } from '../content/data';
import { addDays, dayOf, daysBetween, nextDayOf } from '../data/source';
import { useReviewLink } from '../hooks/useReviewLink';
import { useToday } from '../hooks/useToday';
import { bengaliDate, civil, civilLong, hijriDay, hijriMonthYear, inDays } from '../logic/text';
import { useCalendarPrefs } from '../store';

// A special day's page (task EV-04): its name and when it falls. What it means, what to do and the
// references come in once each is verified (EV-05, CLAUDE.md rule 3).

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
  const asked = link.day ? dayOf(link.day) : null;
  const day = asked?.islamic.some((e) => e.id === id) ? asked : nextDayOf(id, today);
  const night = day?.islamic.some((e) => e.id === id && e.night);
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
        accessibilityLabel={`${special.name[lang]}, ${special.badge[lang]}`}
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
              {special.name[lang]}
            </Text>
            <Text
              variant="lead"
              display
              tone="hero"
              className="self-stretch text-center"
              style={{ writingDirection: 'rtl', lineHeight: 34 }}
              accessibilityLanguage="ar"
            >
              {special.arabic}
            </Text>
          </View>
        </ArchHero>
      </View>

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
                    ? `${digits(day.hijri.day, lang)} ${hijriMonthYear(day.hijri, lang)}`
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
                  : t('calendar.maghribNote', { date: hijriDay(day.hijri, lang), eve })}
              </Text>
            ) : null}
            <Text variant="small" tone="muted">
              {`${t('calendar.heroUq')} · ${t('app.events.sample')}`}
            </Text>
            <Text variant="small" tone="muted">
              {t('calendar.moonNote')}
            </Text>
          </>
        ) : (
          <Text tone="muted">{t('app.events.outside')}</Text>
        )}
      </Card>

      <Card className="gap-1 p-4">
        <SectionTitle icon="book">{t('specialDays.referencesLabel')}</SectionTitle>
        <Text variant="small" tone="muted">
          {t('app.events.refsLater')}
        </Text>
      </Card>
    </Screen>
  );
}
