import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { setLang, useLang, type Lang } from '@/features/settings/langStore';
import { useZikr, zikrStore } from '@/features/zikr/store';
import { setThemeMode } from '@/theme/ThemeProvider';
import { themeModes, type ThemeMode } from '@/theme/resolve';
import { Chip } from '@/ui/Inputs';
import { useEntering } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { HeroFrame } from '../components/HeroFrame';
import { ArchInfo } from '../components/HeroParts';
import { PrayerTimeline } from '../components/PrayerTimeline';
import { CounterValue, QuickCard, TrackerValue } from '../components/QuickCards';
import { FastingSheet, TimesSheet, TrackerSheet } from '../components/Sheets';
import { SkyHero } from '../components/SkyHero';
import { VerseCard } from '../components/VerseCard';
import { SetPlaceCard, ZoneMismatchCard } from '../components/PlaceCards';
import { heroInfo } from '../heroInfo';
import { useHomeDay, useNow, usePlaceLabel, useZoneMismatch } from '../hooks';
import { applySim, setProto, useProto } from '../proto';
import { nextRowId, type PrayerId } from '../schedule';
import { verseOfDay } from '../verses';
import { useTranslation } from 'react-i18next';
import { formatTime } from '@bustandeen/core';

import { calendarDay, islamicDay, noonOf } from '@/lib/days';
import { digits } from '@/lib/format';

function Block({ index, children }: { index: number; children: ReactNode }) {
  return <Animated.View entering={useEntering(index)}>{children}</Animated.View>;
}

/** Hijri date from the platform calendar; null when the runtime has no Islamic calendar (then the
 *  prototype shows a labelled placeholder). Real Hijri comes from core in Phase 3. */
function hijriText(d: Date, lang: Lang): string | null {
  try {
    const s = new Intl.DateTimeFormat(`${lang === 'bn' ? 'bn-BD' : 'en'}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(d)
      .replace(/\s*যুগ$/, '');
    return s.includes(String(d.getFullYear())) ? null : s;
  } catch {
    return null;
  }
}

type SheetKey = 'times' | 'tracker' | 'fasting' | null;

/** The five prayers a day; sunrise is shown but not tracked. */
const TRACKED = 5;

function HomeBody({ active }: { active: boolean }) {
  const lang = useLang();
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const proto = useProto();
  const now = applySim(useNow(), proto.simMinutes, proto.simAt);

  const [done, setDone] = useState<Record<string, boolean>>(
    active ? { fajr: true, dhuhr: true } : {}
  );
  // Real zikr data (local, task P2-zikr-counter); the other cards are still samples.
  const zikr = useZikr();
  useFocusEffect(
    useCallback(() => {
      zikrStore().refreshDay();
    }, [])
  );
  const [sheet, setSheet] = useState<SheetKey>(null);

  const num = (n: number | string) => digits(n, lang);
  // The saved place's day from core (null with no place); the hero and the sheets read only this.
  const day = useHomeDay(now);
  const placeLabel = usePlaceLabel();
  const mismatch = useZoneMismatch(now);
  const clock = (d: Date) => num(formatTime(d));
  const info = useMemo(
    () => (day ? heroInfo(day, now, t, lang, proto.fasting) : null),
    [day, now, t, lang, proto.fasting]
  );
  const prayers = day?.prayers ?? [];
  const tracked = prayers.filter((p) => p.tracked);
  // Minutes on the display clock, counted from the prayer date's midnight (schedule.ts); drawing only.
  const nowMinutes = day ? day.nowMinutes + now.getSeconds() / 60 : 0;
  // The current prayer's window on the arc: from its start to where core ends it (Fajr ends at sunrise).
  const end = day?.widget.currentMandatoryEnd;
  const current =
    info?.kind === 'prayer' ? day?.prayers.find((p) => p.id === info.currentId) : null;
  const window = day && current && end ? { start: current.minutes, end: day.toMinutes(end) } : null;
  // The latest prayer whose time has started, so the timeline keeps a "you are here" through a
  // forbidden time or a gap.
  const startedId = [...tracked].reverse().find((p) => p.minutes <= nowMinutes)?.id ?? null;
  const doneCount = tracked.filter((p) => done[p.id]).length;
  const names = {
    fajr: t('prayerTimes.fajr'),
    sunrise: t('salatNames.sunrise'),
    dhuhr: t('prayerTimes.dhuhr'),
    asr: t('prayerTimes.asr'),
    maghrib: t('prayerTimes.maghrib'),
    isha: t('prayerTimes.isha'),
  } satisfies Record<PrayerId, string>;

  const toggle = (id: PrayerId) => {
    const nowDone = !done[id];
    setDone((d) => ({ ...d, [id]: nowDone }));
    if (nowDone && tracked.filter((p) => p.id !== id).every((p) => done[p.id])) {
      toast.show(t('app.allDone'), 'success');
    }
  };

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  // Today's date at the saved place (the phone's without one), as on the website's Home.
  const date = noonOf(calendarDay(now)).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const hijri = hijriText(noonOf(islamicDay(now)), lang) ?? t('app.hijriFallback');
  const open = (key: Exclude<SheetKey, null>) => () => setSheet(key);
  const lbl = (name: string) => t('app.openCard', { name });

  return (
    <Screen scroll>
      <Block index={0}>
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text variant="title" display weight="bold">
              {date}
            </Text>
            <Text variant="small" tone="gold" weight="medium">
              {hijri}
            </Text>
            {day?.placeClockZone && placeLabel ? (
              <Text variant="caption" tone="gold" weight="medium">
                {t('home.placeClock', { place: placeLabel })}
              </Text>
            ) : null}
          </View>
          {placeLabel ? (
            <Chip
              label={placeLabel}
              onPress={() => router.push('/place')}
              testID="home-place-chip"
            />
          ) : null}
        </View>
      </Block>

      {mismatch ? (
        <ZoneMismatchCard
          place={mismatch.place}
          time={num(mismatch.time)}
          onKeep={mismatch.keep}
          onUpdate={() => router.push('/place')}
        />
      ) : null}

      <Block index={1}>
        {day && info ? (
          <HeroFrame frame={proto.frame}>
            {proto.layout === 'a' ? (
              <ArchInfo info={info}>
                <PrayerTimeline
                  prayers={prayers}
                  nowMinutes={nowMinutes}
                  currentId={startedId}
                  done={done}
                  names={names}
                  onToggle={toggle}
                />
              </ArchInfo>
            ) : (
              <SkyHero
                day={day}
                info={info}
                nowMinutes={nowMinutes}
                window={window}
                done={done}
                names={names}
                onToggle={toggle}
                row={
                  proto.prayerRow ? (
                    <PrayerTimeline
                      prayers={prayers}
                      nowMinutes={nowMinutes}
                      currentId={startedId}
                      done={done}
                      names={names}
                      onToggle={toggle}
                    />
                  ) : undefined
                }
              />
            )}
          </HeroFrame>
        ) : (
          <SetPlaceCard onPress={() => router.push('/place')} />
        )}
      </Block>

      <Block index={2}>
        <VerseCard verse={verseOfDay(now)} lang={lang} />
      </Block>

      <Block index={3}>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <QuickCard
              icon="clock"
              title={t('app.cardTimes')}
              label={lbl(t('app.cardTimes'))}
              onPress={day ? open('times') : () => router.push('/place')}
            >
              {info ? (
                <>
                  <Text variant="small" tone="muted">
                    {info.next.name}
                  </Text>
                  <Text variant="h2" tabular>
                    {info.next.time}
                  </Text>
                </>
              ) : (
                <Text variant="small" tone="emerald" weight="semibold">
                  {t('home.setLocationShort')}
                </Text>
              )}
            </QuickCard>
          </View>
          <View className="flex-1">
            <QuickCard
              icon="check"
              title={t('app.cardTracker')}
              label={lbl(t('app.cardTracker'))}
              onPress={day ? open('tracker') : () => router.push('/place')}
            >
              <TrackerValue
                done={doneCount}
                total={TRACKED}
                label={`${t('app.prayersToday')}: ${doneCount}/${TRACKED}`}
                num={num}
              />
            </QuickCard>
          </View>
        </View>
      </Block>

      <Block index={4}>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <QuickCard
              icon="counter"
              title={t('home.quick.zikr')}
              label={lbl(t('home.quick.zikr'))}
              calling={zikr.todayTotal === 0 && zikr.streak === 0}
              onPress={() => router.push('/zikr')}
            >
              <CounterValue
                count={zikr.todayTotal}
                streak={zikr.streak}
                countLabel={t('app.todayWord')}
                streakLabel={t('app.dayStreak')}
                word={t('home.quick.zikr')}
                num={num}
              />
            </QuickCard>
          </View>
          <View className="flex-1">
            <QuickCard
              icon="book"
              title={t('home.quick.quran')}
              label={lbl(t('home.quick.quran'))}
              onPress={() => router.navigate('/quran')}
            >
              <CounterValue
                count={0}
                streak={active ? 4 : 0}
                countLabel={t('app.pagesToday')}
                streakLabel={t('app.dayStreak')}
                word={t('home.quick.quran')}
                num={num}
              />
            </QuickCard>
          </View>
        </View>
      </Block>

      <Block index={5}>
        <QuickCard
          icon="moon"
          title={t('app.cardFasting')}
          label={lbl(t('app.cardFasting'))}
          onPress={open('fasting')}
        >
          <CounterValue
            count={active ? 6 : 0}
            streak={0}
            countLabel={t('app.daysThisMonth')}
            streakLabel={t('app.dayStreak')}
            word={t('app.cardFasting')}
            num={num}
          />
        </QuickCard>
      </Block>

      <Text variant="caption" tone="faint" className="text-center">
        {t('app.sampleNote')}
      </Text>

      <TimesSheet
        visible={sheet === 'times'}
        onClose={() => setSheet(null)}
        prayers={prayers}
        clock={clock}
        nextId={day ? nextRowId(day) : null}
      />
      <TrackerSheet
        visible={sheet === 'tracker'}
        onClose={() => setSheet(null)}
        prayers={prayers}
        clock={clock}
        done={done}
        onToggle={toggle}
        nextId={day ? nextRowId(day) : null}
      />
      <FastingSheet
        visible={sheet === 'fasting'}
        onClose={() => setSheet(null)}
        fast={day ? { sehri: day.fastTimes.sehri, maghrib: day.fastTimes.maghrib } : null}
        clock={clock}
      />
    </Screen>
  );
}

/** Dev only: `bustandeen://?theme=night&layout=b&t=780&fast=0&active=0&lang=bn` sets the prototype
 *  state from a link, so a phone or an emulator can open any state directly. */
function useProtoLink() {
  const p = useLocalSearchParams<{
    theme?: string;
    layout?: string;
    frame?: string;
    t?: string;
    fast?: string;
    active?: string;
    lang?: string;
  }>();
  useEffect(() => {
    if (!__DEV__) return;
    if (p.theme && (themeModes as readonly string[]).includes(p.theme)) {
      setThemeMode(p.theme as ThemeMode);
    }
    if (p.lang === 'en' || p.lang === 'bn') setLang(p.lang);
    setProto({
      ...(p.layout === 'a' || p.layout === 'b' ? { layout: p.layout } : null),
      ...(p.frame === 'arch' || p.frame === 'plain' ? { frame: p.frame } : null),
      ...(p.t ? { simMinutes: p.t === 'live' ? null : Number(p.t) } : null),
      ...(p.fast ? { fasting: p.fast === '1' } : null),
      ...(p.active ? { active: p.active === '1' } : null),
    });
  }, [p.theme, p.layout, p.frame, p.t, p.fast, p.active, p.lang]);
}

export function HomeScreen() {
  useProtoLink();
  const { active } = useProto();
  // A new key rebuilds the body with the other sample state (first-run empty or active).
  return <HomeBody key={String(active)} active={active} />;
}
