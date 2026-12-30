import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HIJRI_ERA } from '@/features/events/content/data';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { ArchHero } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Skeleton } from '@/ui/Feedback';
import { CardLight } from '@/ui/Moments';
import { Text } from '@/ui/Text';

import type { FastClock } from '../logic/ramadan';
import { CountdownPill } from './CountdownPill';
import { RamadanSky } from './RamadanSky';
import { ExcusedFast, HeroLink, KEPT_LIGHT_AT, Medallion, ProgressLine, WillSync } from './parts';

export interface RamadanTimes {
  /** The two times, written out: today's, or tomorrow's after Maghrib. */
  suhoor: string;
  iftar: string;
  clock: FastClock;
  /** Where the sun or the moon stands; null when it cannot be drawn. */
  sky: { at: number; night: boolean } | null;
  /** The last minutes before iftar: a warm light. */
  nearIftar: boolean;
}

/** The Ramadan page's one arch (web `RamadanDayArch`): the day, the countdown, the month so far, the times and
 *  today's fast. Ramadan is owed, so there is no "intending" here, as on the website. */
export function RamadanArch({
  title,
  sub,
  total,
  year,
  fasted,
  tarawih,
  times,
  only30 = false,
  longTitle,
  askPlace,
  state,
  waiting,
  kept = null,
  doneText,
  onSetPlace,
  onLog,
  onUnlog,
  lang,
}: {
  /** "Day 13", or "Night 1 of Ramadan" on the eve. */
  title: string;
  sub: string | null;
  total: number;
  year: number;
  fasted: number;
  tarawih: number;
  times: RamadanTimes | null;
  /** The times are for a day that comes only if Ramadan has 30 days: they say so, and nothing counts down to it. */
  only30?: boolean;
  /** A smaller title, so "Possible day 30" stays inside the dome at large text. */
  longTitle?: boolean;
  /** No saved place. (Times are also absent once Ramadan has ended: then nothing is asked.) */
  askPlace: boolean;
  /** `hidden`: no action (the eve). `reading`: today's fast is not known yet. */
  state: 'open' | 'fasted' | 'excused' | 'reading' | 'hidden';
  /** A change to today's fast is not on the server yet. */
  waiting: boolean;
  /** The person has just said that today's fast is kept: its light plays, once for each number. */
  kept?: number | null;
  doneText: string;
  onSetPlace: () => void;
  onLog: () => void;
  onUnlog: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const num = (n: number) => digits(n, lang);
  const summary = t('ramadan.fastedTarawihSummary', {
    fasted: num(fasted),
    tarawih: num(tarawih),
  });
  const light = state === 'fasted' ? kept : null;
  const arch = (
    <ArchHero testID="ramadan-arch" glow={times?.nearIftar ? 'hero-gold' : 'hero-ink'}>
      <View className="gap-4">
        <View accessible accessibilityRole="header">
          <Text
            variant="caption"
            tone="heroGold"
            weight="bold"
            fullWidth
            className="self-stretch text-center"
          >
            {`${t('ramadan.ramadanYear', { year: num(year) })} ${HIJRI_ERA[lang]}`}
          </Text>
          <Text
            variant={longTitle ? 'h2' : 'display'}
            weight="bold"
            tone="hero"
            fullWidth
            className="self-stretch text-center"
          >
            {title}
          </Text>
          {sub ? (
            <Text
              variant="small"
              tone="hero"
              weight="semibold"
              fullWidth
              className="-mt-1 self-stretch text-center opacity-80"
            >
              {sub}
            </Text>
          ) : null}
        </View>

        {times && !only30 ? (
          times.sky ? (
            <RamadanSky sky={times.sky}>
              <CountdownPill next={times.clock.next} until={times.clock.until} lang={lang} />
            </RamadanSky>
          ) : (
            <CountdownPill next={times.clock.next} until={times.clock.until} lang={lang} />
          )
        ) : null}

        <View className="gap-1.5" accessible accessibilityLabel={summary}>
          <ProgressLine value={fasted} max={total} onHero />
          <Text variant="small" tone="hero" fullWidth className="self-stretch opacity-90">
            {summary}
          </Text>
        </View>

        {times ? (
          <View className="gap-2">
            {times.clock.tomorrow || only30 ? (
              <Text
                variant="caption"
                tone="heroGold"
                weight="bold"
                fullWidth
                className="self-stretch text-center"
              >
                {only30
                  ? `${t('common.tomorrow')} · ${t('ramadan.sheetPossible30')}`
                  : t('common.tomorrow')}
              </Text>
            ) : null}
            <View className="flex-row justify-between gap-3">
              <TimeEnd label={t('ramadan.suhoorEndsFajr')} time={times.suhoor} />
              <TimeEnd label={t('ramadan.iftarMaghrib')} time={times.iftar} end />
            </View>
          </View>
        ) : askPlace ? (
          <HeroLink
            label={t('ramadan.setLocationPrompt')}
            icon="location"
            tone="heroGold"
            onPress={onSetPlace}
            testID="ramadan-set-place"
          />
        ) : null}

        {state === 'excused' ? <ExcusedFast /> : null}
        {state === 'reading' ? <Skeleton height={48} radius={24} /> : null}
        {state === 'open' ? (
          <Button
            label={t('ramadan.iFastedToday')}
            icon="check"
            onPress={onLog}
            fill
            testID="ramadan-log"
          />
        ) : null}
        {state === 'fasted' ? (
          <View className="gap-1">
            <Medallion key={light ?? 'rest'} icon="check" tone="good" kept={light !== null} />
            <Text
              tone="hero"
              weight="bold"
              fullWidth
              className="mb-2 mt-1 self-stretch text-center"
            >
              {doneText}
            </Text>
            {confirm ? (
              <View className="flex-row flex-wrap justify-center gap-3">
                <HeroLink
                  label={t('ramadan.yesRemoveIt')}
                  onPress={() => {
                    setConfirm(false);
                    onUnlog();
                  }}
                />
                <HeroLink
                  label={t('ramadan.keep')}
                  tone="heroGold"
                  onPress={() => setConfirm(false)}
                />
              </View>
            ) : (
              <HeroLink
                label={t('ramadan.loggedByMistake')}
                onPress={() => setConfirm(true)}
                testID="ramadan-mistake"
              />
            )}
          </View>
        ) : null}
        {waiting ? <WillSync onHero /> : null}
      </View>
    </ArchHero>
  );
  return (
    <View>
      {arch}
      {light === null ? null : (
        <CardLight key={light} shape="arch" delay={KEPT_LIGHT_AT} color="hero-gold" />
      )}
    </View>
  );
}

/** One end of the fast: a name and its time. */
function TimeEnd({ label, time, end = false }: { label: string; time: string; end?: boolean }) {
  return (
    <View accessible className={`min-w-0 flex-1 ${end ? 'items-end' : 'items-start'}`}>
      <Text variant="caption" tone="hero" className="opacity-90">
        {label}
      </Text>
      <Text variant="lead" tone="hero" weight="bold" tabular>
        {time}
      </Text>
    </View>
  );
}
