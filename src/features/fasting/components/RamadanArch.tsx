import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HIJRI_ERA } from '@/features/events/content/data';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { ArchHero } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { ExcusedFast, HeroLink, Medallion, ProgressLine, sampleClock } from './parts';

export interface RamadanTimes {
  suhoor: number;
  iftar: number;
  /** Which one is next, and how long until then, already written out. */
  next: 'suhoor' | 'iftar';
  left: string;
  /** After Maghrib: the times are the next fast's. */
  tomorrow: boolean;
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
  excusedCount,
  times,
  askPlace,
  state,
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
  excusedCount: number;
  times: RamadanTimes | null;
  /** No saved place. (Times are also absent once Ramadan has ended: then nothing is asked.) */
  askPlace: boolean;
  /** `hidden`: discreet mode on an excused day. No action and nothing said about why. */
  state: 'open' | 'fasted' | 'excused' | 'hidden';
  doneText: string;
  onSetPlace: () => void;
  onLog: () => void;
  onUnlog: () => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const num = (n: number) => digits(n, lang);
  const summary = [
    t('ramadan.fastedTarawihSummary', { fasted: num(fasted), tarawih: num(tarawih) }),
    ...(excusedCount ? [t('ramadan.excusedAutoQada', { count: num(excusedCount) as never })] : []),
  ].join(' · ');
  return (
    <ArchHero testID="ramadan-arch">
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
          <Text variant="display" tone="hero" fullWidth className="self-stretch text-center">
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

        {times ? (
          <View
            className="flex-row items-center gap-3 self-center rounded-full border border-border bg-deep px-5 py-2"
            accessible
            accessibilityLabel={`${t(times.next === 'suhoor' ? 'ramadan.suhoorIn' : 'ramadan.iftarIn')} ${times.left}`}
          >
            <Icon
              name={times.next === 'suhoor' ? 'moon' : 'sun'}
              size={22}
              color={times.next === 'suhoor' ? 'info' : 'gold'}
            />
            <View>
              <Text variant="caption" tone="muted" weight="semibold" tight>
                {t(times.next === 'suhoor' ? 'ramadan.suhoorIn' : 'ramadan.iftarIn')}
              </Text>
              <Text variant="title" weight="bold" tabular tight>
                {times.left}
              </Text>
            </View>
          </View>
        ) : null}

        <View className="gap-1.5" accessible accessibilityLabel={summary}>
          <ProgressLine value={fasted} max={total} onHero />
          <Text variant="small" tone="hero" fullWidth className="self-stretch opacity-90">
            {summary}
          </Text>
        </View>

        {times ? (
          <View className="gap-2">
            {times.tomorrow ? (
              <Text
                variant="caption"
                tone="heroGold"
                weight="bold"
                fullWidth
                className="self-stretch text-center"
              >
                {t('common.tomorrow')}
              </Text>
            ) : null}
            <View className="flex-row gap-2">
              <TimeInset
                label={t('ramadan.suhoorEndsFajr')}
                time={sampleClock(times.suhoor, lang)}
                quote={t('fastingRules.suhoorHadith')}
              />
              <TimeInset
                label={t('ramadan.iftarMaghrib')}
                time={sampleClock(times.iftar, lang)}
                quote={t('fastingRules.iftarHadith')}
              />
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
            <Medallion icon="check" tone="good" />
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
      </View>
    </ArchHero>
  );
}

function TimeInset({ label, time, quote }: { label: string; time: string; quote: string }) {
  return (
    <View className="min-w-0 flex-1 rounded-control border border-border bg-deep p-3">
      <View accessible className="grow">
        <Text variant="caption" tone="muted" weight="semibold">
          {label}
        </Text>
        <Text variant="title" weight="bold" tabular>
          {time}
        </Text>
        <Text variant="caption" tone="muted" className="mt-1">
          {quote}
        </Text>
      </View>
    </View>
  );
}
