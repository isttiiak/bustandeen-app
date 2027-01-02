import {
  foreignPlaceZone,
  formatTime,
  type DayTimelineEntry,
  type PrayerTimesResult,
} from '@bustandeen/core';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useNow } from '@/features/home/hooks';
import { PRAYER_KEY } from '@/features/home/schedule';
import type { StoredPlace } from '@/features/place/logic/places';
import { placeLabel, placeOf, placeShortLabel } from '@/features/place/logic/placeLabel';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { Icon } from '@/ui/Icon';
import { useRaised } from '@/ui/raised';
import { Text } from '@/ui/Text';

import { clockState, formatCountdown, nextFast, spentShare } from '../logic/clock';
import { asrEndText, ishaEndText } from '../logic/endText';
import { NAFL_WORDS, FORBIDDEN_WORDS } from '../logic/timeline';
import { AsrStillOpenText } from './AsrStillOpen';

/** The clock as the website shows it: `hh:mm:ss AM`, on the saved place's clock when the phone is on another zone. */
export function clockText(now: Date, zone: string | null): string {
  return now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    ...(zone ? { timeZone: zone } : null),
  });
}

/**
 * The arch hero of the Prayer Times page (website `LiveClockCard.tsx`): the title and dates, a big live clock,
 * the current prayer and its countdown, the next prayer, the next fast's suhoor and iftar, and an open forbidden
 * or nafl window. It owns its 1-second tick so the timeline below re-renders only once a minute.
 */
export function LiveClock({
  times,
  entries,
  place,
  header,
  onSimNow,
}: {
  times: PrayerTimesResult | null;
  entries: readonly DayTimelineEntry[];
  place: StoredPlace | null;
  header: ReactNode;
  /** Dev only: the pretend clock of the prototype links. */
  onSimNow?: (now: Date) => Date;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const live = useNow();
  const now = onSimNow ? onSimNow(live) : live;
  const n = (s: string | number) => digits(s, lang);
  const time = (d: Date) => n(formatTime(d));

  const zone = foreignPlaceZone(now);
  const state = times ? clockState(times, entries, place, now) : null;
  const afterMaghrib = !!times && now >= times.maghrib;
  const fast = useMemo(
    () => (times ? nextFast(times, place, afterMaghrib) : null),
    [times, place, afterMaghrib]
  );

  const glow = useRaised('hero-gold');
  const spent = state && times ? spentShare(state, times, now) : null;
  const endMs = state?.currentEnd ? state.currentEnd.getTime() - now.getTime() : null;
  const counting = endMs !== null && endMs > 0;
  const countdown = state
    ? formatCountdown(counting ? endMs : state.nextTime.getTime() - now.getTime(), lang)
    : '';
  // Sunrise is a "current" period too (after Fajr, "After: Sunrise"); Home's keys name it in both languages.
  const currentName = state ? t(PRAYER_KEY[state.current]) : '';
  const nextName = state ? t(PRAYER_KEY[state.next]) : '';
  const ends = state?.asr
    ? asrEndText(state.asr, t, time)
    : state?.isha
      ? ishaEndText(state.isha, t, time)
      : null;

  return (
    <ArchHero testID="prayer-times-hero">
      <View className="items-center">
        {header}
        <Text
          variant="display"
          tone="hero"
          tabular
          className="mt-3 text-center"
          accessibilityLabel={`${t('home.timeNow')} ${clockText(now, zone)}`}
          testID="prayer-times-clock"
        >
          {n(clockText(now, zone))}
        </Text>
        {zone ? (
          <Text variant="caption" tone="heroGold" weight="medium" className="text-center">
            {t('home.placeClock', {
              place: placeOf(
                placeShortLabel(place, zone, lang) || placeLabel(place?.name ?? '', lang),
                lang
              ),
            })}
          </Text>
        ) : null}
        {!place ? (
          <Text variant="small" tone="hero" className="mt-3 text-center opacity-80">
            {t('prayerTimes.setLocationHint')}
          </Text>
        ) : null}
      </View>

      {state ? (
        <View
          className="mt-4 gap-2"
          accessible
          accessibilityLabel={[
            `${state.currentTrackable ? t('prayerTimes.current') : t('prayerTimes.after')} ${currentName}`,
            `${counting ? t('prayerTimes.endsIn') : t('prayerTimes.nextIn')} ${countdown}`,
            ...(ends ? [ends] : []),
            `${t('prayerTimes.next')} ${nextName} ${t('prayerTimes.startsAt')} ${time(state.nextTime)}`,
          ].join('. ')}
        >
          {/* The one thing to see first: the prayer whose time it is, lit and larger than the rest (owner's phone test of
              build 010). Between two prayers nothing is lit. */}
          <View
            className={`gap-3 rounded-card border-2 px-4 py-3.5 ${
              state.currentTrackable
                ? 'border-hero-gold bg-hero-gold/20'
                : 'border-hero-ink/20 bg-hero-ink/5'
            }`}
            style={state.currentTrackable ? glow.shadow : undefined}
            testID="prayer-times-current"
          >
            <View className="flex-row flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <View>
                <Text
                  variant="caption"
                  tone={state.currentTrackable ? 'heroGold' : 'hero'}
                  weight="bold"
                  className="uppercase"
                >
                  {state.currentTrackable ? t('prayerTimes.current') : t('prayerTimes.after')}
                </Text>
                <Text variant="h1" tone="hero" weight="bold">
                  {currentName}
                </Text>
              </View>
              <View className="items-end">
                <Text variant="caption" tone="hero" weight="semibold" className="uppercase">
                  {counting ? t('prayerTimes.endsIn') : t('prayerTimes.nextIn')}
                </Text>
                <Text
                  variant="title"
                  tone="heroGold"
                  weight="bold"
                  tabular
                  testID="prayer-times-countdown"
                >
                  {n(countdown)}
                </Text>
              </View>
            </View>
            {ends ? (
              <Text variant="caption" tone="hero" tabular testID="prayer-times-ends">
                {ends}
              </Text>
            ) : null}
            {spent !== null ? (
              <View
                className="h-1.5 overflow-hidden rounded-full bg-hero-ink/20"
                testID="prayer-times-spent"
              >
                <View
                  className="h-full rounded-full bg-hero-gold"
                  style={{ width: `${Math.round(spent * 100)}%` }}
                />
              </View>
            ) : null}
          </View>
          <View className="flex-row items-center justify-between gap-2 px-4 py-1">
            <Text variant="small" tone="hero" className="flex-1">
              {`${t('prayerTimes.next')}: `}
              <Text variant="small" tone="hero" weight="bold">
                {nextName}
              </Text>
            </Text>
            <Text variant="small" tone="hero" weight="semibold" tabular>
              {`${t('prayerTimes.startsAt')} ${time(state.nextTime)}`}
            </Text>
          </View>
        </View>
      ) : null}

      {fast ? (
        <View
          className="mt-3 rounded-control border border-hero-ink/20 bg-hero-ink/5 px-3 py-2.5"
          testID="prayer-fast-times"
          accessible
          accessibilityLabel={`${fast.tomorrow ? t('prayerTimes.fastTomorrow') : t('prayerTimes.fastToday')}. ${t(
            'app.suhoorEnds'
          )} ${time(fast.sehri)}. ${t('prayerTimes.iftar')} ${time(fast.iftar)}`}
        >
          <Text variant="caption" tone="hero" weight="bold" className="uppercase opacity-70">
            {fast.tomorrow ? t('prayerTimes.fastTomorrow') : t('prayerTimes.fastToday')}
          </Text>
          <View className="mt-1.5 flex-row">
            <View className="flex-1 items-center">
              <Text variant="caption" tone="hero" className="text-center opacity-70">
                {t('app.suhoorEnds')}
              </Text>
              <Text
                tone="hero"
                weight="bold"
                tabular
                className={!fast.tomorrow && now >= fast.sehri ? 'opacity-50' : ''}
              >
                {time(fast.sehri)}
              </Text>
            </View>
            <View className="w-px bg-hero-ink/20" />
            <View className="flex-1 items-center">
              <Text variant="caption" tone="hero" className="text-center opacity-70">
                {t('prayerTimes.iftar')}
              </Text>
              <Text tone="heroGold" weight="bold" tabular>
                {time(fast.iftar)}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      {state?.forbidden ? (
        <View
          className="mt-3 flex-row items-start gap-2 rounded-control border border-hero-danger/50 bg-hero-danger/10 px-3 py-2.5"
          testID="prayer-times-forbidden-now"
          accessible
        >
          <Icon name="ban" size={20} color="hero-danger" />
          <View className="flex-1">
            <Text variant="small" tone="hero" weight="bold">
              {t(FORBIDDEN_WORDS[state.forbidden.id].label)}
            </Text>
            <Text variant="caption" tone="hero" className="opacity-80">
              {`${t('prayerTimes.endsAt')} ${time(state.forbidden.end)}`}
            </Text>
            {state.asr ? <AsrStillOpenText hero /> : null}
          </View>
        </View>
      ) : state?.nafl ? (
        <View
          className="mt-3 flex-row items-start gap-2 rounded-control border border-hero-ink/30 bg-hero-ink/10 px-3 py-2.5"
          testID="prayer-times-nafl-now"
          accessible
        >
          <Icon name={NAFL_WORDS[state.nafl.id].icon} size={20} color="hero-gold" />
          <View className="flex-1">
            <Text variant="small" tone="hero" weight="bold">
              {`${t(NAFL_WORDS[state.nafl.id].label)} ${t('prayerTimes.time')}`}
            </Text>
            <Text variant="caption" tone="hero" className="opacity-80">
              {`${t('prayerTimes.until')} ${time(state.nafl.end)}`}
            </Text>
          </View>
        </View>
      ) : null}
    </ArchHero>
  );
}
